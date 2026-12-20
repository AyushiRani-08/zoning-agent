const { z } = require('zod');
const User = require('../models/User');
const Report = require('../models/Report');
const Rule = require('../models/Rule');
const Zone = require('../models/Zone');
const { AppError } = require('../utils/errors');
const { extractRuleFromBylawText } = require('../services/agent/ruleExtractor');
const { enqueueJob } = require('../services/jobs/jobQueue');
const RegulatoryAlert = require('../models/RegulatoryAlert');
const { checkRegulatorySources } = require('../services/zoning/regulatoryMonitor');

// ── Zod Schemas ──────────────────────────────────────────────────────────────

const ruleFieldsSchema = z.object({
  ruleVersion: z.string().min(1).trim().optional(),
  zoneCode: z.string().min(1).trim(),
  zoneName: z.string().min(1).trim(),
  region: z.string().min(1).trim(),
  applicability: z.string().min(1).trim(),
  industryCategory: z.string().min(1).trim(),
  permittedUses: z.array(z.string().trim().min(1)).min(1),
  conditionalUses: z.array(z.string().trim().min(1)).optional().default([]),
  far: z.number().positive(),
  farBasis: z.string().min(1).trim(),
  minRoadWidthM: z.number().positive(),
  maxHeightM: z.number().positive(),
  groundCoveragePct: z.union([z.number().min(1).max(100), z.null()]).optional().default(null),
  setbacks: z.object({
    front: z.number().nonnegative(),
    side: z.number().nonnegative(),
    rear: z.number().nonnegative(),
  }),
  conditions: z.array(z.object({
    label: z.string().min(1),
    minRoadWidthM: z.number().nonnegative().optional(),
    maxRoadWidthM: z.number().positive().optional(),
    minPlotAreaSqM: z.number().nonnegative().optional(),
    maxPlotAreaSqM: z.number().positive().optional(),
    far: z.number().positive().optional(),
    groundCoveragePct: z.number().min(1).max(100).nullable().optional(),
    maxHeightM: z.number().positive().optional(),
    setbacks: z.object({
      front: z.number().nonnegative().optional(),
      side: z.number().nonnegative().optional(),
      rear: z.number().nonnegative().optional(),
    }).optional(),
  })).optional().default([]),
  source: z.string().min(1).trim(),
  sourceUrl: z.string().url(),
  sourceReference: z.string().min(1).trim(),
  effectiveDate: z.string().min(1),
});

const createRuleSchema = ruleFieldsSchema.omit({ ruleVersion: true });
const updateRuleSchema = ruleFieldsSchema.partial().extend({
  status: z.enum(['draft', 'archived']).optional(),
});

const extractRuleSchema = z.object({
  bylawText: z.string().min(20, 'Bylaw text must be at least 20 characters'),
  saveAsDraft: z.boolean().optional().default(false),
  sourceUrl: z.string().url().optional(),
  sourceReference: z.string().min(1).optional(),
  effectiveDate: z.string().min(1).optional(),
}).superRefine((data, ctx) => {
  if (data.saveAsDraft && (!data.sourceUrl || !data.sourceReference || !data.effectiveDate)) {
    ctx.addIssue({
      code: 'custom',
      message: 'A source URL, exact citation, and effective date are required to save an extracted draft.',
    });
  }
});

const createZoneSchema = z.object({
  code: z.string().min(1).trim(),
  name: z.string().min(1).trim(),
  region: z.string().min(1).trim().optional().default('Tamil Nadu'),
  source: z.string().min(1).trim(),
  sourceUrl: z.string().url(),
  sourceReference: z.string().min(1).trim(),
  effectiveDate: z.string().min(1),
  geometry: z.object({
    type: z.literal('Polygon'),
    coordinates: z.array(z.array(z.array(z.number()).length(2)).min(4)).min(1),
  }),
});

const updateRoleSchema = z.object({
  role: z.enum(['user', 'admin']),
});

// ── Stats ────────────────────────────────────────────────────────────────────

exports.getStats = async (req, res, next) => {
  try {
    const [
      usersCount,
      reportsCount,
      zonesCount,
      rulesTotal,
      rulesActive,
      rulesDraft,
      rulesArchived,
      verdictAgg,
    ] = await Promise.all([
      User.countDocuments(),
      Report.countDocuments(),
      Zone.countDocuments(),
      Rule.countDocuments(),
      Rule.countDocuments({ status: 'active' }),
      Rule.countDocuments({ status: 'draft' }),
      Rule.countDocuments({ status: 'archived' }),
      Report.aggregate([
        { $group: { _id: '$verdict', count: { $sum: 1 } } },
      ]),
    ]);

    const verdicts = {
      feasible: 0,
      conditionally_feasible: 0,
      not_feasible: 0,
      cannot_assess: 0,
    };
    for (const item of verdictAgg) {
      if (item._id in verdicts) {
        verdicts[item._id] = item.count;
      }
    }

    res.json({
      users: usersCount,
      reports: reportsCount,
      zones: zonesCount,
      rules: {
        total: rulesTotal,
        active: rulesActive,
        draft: rulesDraft,
        archived: rulesArchived,
      },
      verdicts,
    });
  } catch (err) {
    next(err);
  }
};

// ── Rules ────────────────────────────────────────────────────────────────────

exports.listRules = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && ['draft', 'active', 'archived'].includes(req.query.status)) {
      filter.status = req.query.status;
    }
    const rules = await Rule.find(filter).sort({ updatedAt: -1 }).lean();
    res.json({ rules });
  } catch (err) {
    next(err);
  }
};

exports.createRule = async (req, res, next) => {
  try {
    const data = createRuleSchema.parse(req.body);
    const effectiveDate = new Date(data.effectiveDate);
    const ruleVersion = `${data.zoneCode}-${effectiveDate.toISOString().slice(0, 10)}`;
    const existing = await Rule.findOne({ ruleVersion });
    if (existing) {
      return next(new AppError('DUPLICATE_RULE_VERSION', `Rule version "${ruleVersion}" already exists`, 409));
    }
    const rule = await Rule.create({
      ...data,
      ruleVersion,
      effectiveDate,
      status: 'draft',
      sourceDocuments: [{
        key: 'primary',
        title: data.source,
        url: data.sourceUrl,
        reference: data.sourceReference,
        effectiveDate,
      }],
      fieldSources: Object.fromEntries([
        'permittedUses',
        'far',
        'minRoadWidthM',
        'maxHeightM',
        'groundCoveragePct',
        'setbacks.front',
        'setbacks.side',
        'setbacks.rear',
      ].map((field) => [field, 'primary'])),
    });
    res.status(201).json(rule);
  } catch (err) {
    if (err instanceof z.ZodError) {
      const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return next(new AppError('INVALID_REQUEST', 'Invalid rule payload', 400, details));
    }
    next(err);
  }
};

exports.updateRule = async (req, res, next) => {
  try {
    const data = updateRuleSchema.parse(req.body);
    const updateData = { ...data };
    if (data.effectiveDate) updateData.effectiveDate = new Date(data.effectiveDate);
    delete updateData.sourceUrl;
    delete updateData.sourceReference;
    const rule = await Rule.findByIdAndUpdate(
      req.params.id,
      updateData,
      { returnDocument: 'after', runValidators: true }
    );
    if (!rule) return next(new AppError('NOT_FOUND', 'Rule not found', 404));
    res.json(rule);
  } catch (err) {
    if (err instanceof z.ZodError) {
      const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return next(new AppError('INVALID_REQUEST', 'Invalid rule update payload', 400, details));
    }
    next(err);
  }
};

exports.approveRule = async (req, res, next) => {
  try {
    const rule = await Rule.findById(req.params.id);
    if (!rule) return next(new AppError('NOT_FOUND', 'Rule not found', 404));
    const fieldSources = rule.fieldSources instanceof Map
      ? Object.fromEntries(rule.fieldSources)
      : rule.fieldSources || {};
    const requiredSources = [
      'permittedUses', 'far', 'minRoadWidthM', 'maxHeightM', 'groundCoveragePct',
      'setbacks.front', 'setbacks.side', 'setbacks.rear',
    ];
    const sourceKeys = new Set((rule.sourceDocuments || []).map((source) => source.key));
    if (!rule.effectiveDate || requiredSources.some((field) => !sourceKeys.has(fieldSources[field]))) {
      return next(new AppError('INCOMPLETE_PROVENANCE', 'Rule cannot be activated without a source and effective date for every reported parameter', 400));
    }

    await Rule.updateMany(
      { zoneCode: rule.zoneCode, status: 'active', effectiveDate: { $lt: rule.effectiveDate }, effectiveUntil: null },
      { effectiveUntil: rule.effectiveDate }
    );
    rule.status = 'active';
    await rule.save();
    res.json(rule);
  } catch (err) {
    next(err);
  }
};

exports.deleteRule = async (req, res, next) => {
  try {
    const rule = await Rule.findByIdAndDelete(req.params.id);
    if (!rule) return next(new AppError('NOT_FOUND', 'Rule not found', 404));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

exports.extractRule = async (req, res, next) => {
  try {
    const { bylawText, saveAsDraft, sourceUrl, sourceReference, effectiveDate } =
      extractRuleSchema.parse(req.body);

    const runExtraction = async () => {
      const extracted = await extractRuleFromBylawText(bylawText);
      let savedRule = null;
      if (saveAsDraft) {
        const ruleVersion = `${extracted.zoneCode}-${new Date(effectiveDate).toISOString().slice(0, 10)}`;
        const existing = await Rule.findOne({ ruleVersion });
        if (existing) {
          throw new AppError(
            'DUPLICATE_RULE_VERSION',
            `Extracted rule version "${ruleVersion}" already exists.`,
            409
          );
        }
        savedRule = await Rule.create({
          ruleVersion,
          zoneCode: extracted.zoneCode,
          zoneName: extracted.zoneName,
          region: 'Unverified',
          applicability: 'Extracted draft; applicability must be verified',
          industryCategory: 'Unverified',
          far: extracted.far,
          farBasis: 'Extracted value; verify against the cited source',
          groundCoveragePct: extracted.groundCoveragePct,
          maxHeightM: extracted.maxHeightM,
          minRoadWidthM: extracted.minRoadWidthM,
          setbacks: extracted.setbacks,
          permittedUses: extracted.permittedUses,
          conditionalUses: extracted.conditionalUses || [],
          source: extracted.source,
          sourceDocuments: [{
            key: 'primary',
            title: extracted.source,
            url: sourceUrl,
            reference: sourceReference,
            effectiveDate: new Date(effectiveDate),
          }],
          fieldSources: Object.fromEntries([
            'permittedUses',
            'far',
            'minRoadWidthM',
            'maxHeightM',
            'groundCoveragePct',
            'setbacks.front',
            'setbacks.side',
            'setbacks.rear',
          ].map((field) => [field, 'primary'])),
          effectiveDate: new Date(effectiveDate),
          status: 'draft',
        });
      }
      return { extracted, savedRule };
    };

    if (req.query.async === 'true') {
      const job = enqueueJob('rule_extraction', runExtraction, req.user?.id || null);
      return res.status(202).json({ job });
    }

    const result = await runExtraction();
    res.json(result);
  } catch (err) {
    if (err instanceof z.ZodError) {
      const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return next(new AppError('INVALID_REQUEST', 'Invalid extraction request', 400, details));
    }
    next(err);
  }
};

// ── Zones ────────────────────────────────────────────────────────────────────

exports.listZones = async (req, res, next) => {
  try {
    const zones = await Zone.find().sort({ createdAt: -1 }).lean();
    res.json({ zones });
  } catch (err) {
    next(err);
  }
};

exports.createZone = async (req, res, next) => {
  try {
    const data = createZoneSchema.parse(req.body);
    const zone = await Zone.create({
      ...data,
      effectiveDate: new Date(data.effectiveDate),
      status: 'draft',
    });
    res.status(201).json(zone);
  } catch (err) {
    if (err instanceof z.ZodError) {
      const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return next(new AppError('INVALID_REQUEST', 'Invalid zone payload', 400, details));
    }
    next(err);
  }
};

exports.approveZone = async (req, res, next) => {
  try {
    const zone = await Zone.findById(req.params.id);
    if (!zone) return next(new AppError('NOT_FOUND', 'Zone not found', 404));
    await Zone.updateMany(
      { code: zone.code, status: 'active', effectiveDate: { $lt: zone.effectiveDate }, effectiveUntil: null },
      { effectiveUntil: zone.effectiveDate }
    );
    zone.status = 'active';
    await zone.save();
    res.json(zone);
  } catch (err) {
    next(err);
  }
};

exports.deleteZone = async (req, res, next) => {
  try {
    const zone = await Zone.findByIdAndDelete(req.params.id);
    if (!zone) return next(new AppError('NOT_FOUND', 'Zone not found', 404));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

// ── Reports (All Users) ──────────────────────────────────────────────────────

exports.listAllReports = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, parseInt(req.query.limit, 10) || 15);
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.verdict && ['feasible', 'conditionally_feasible', 'not_feasible', 'cannot_assess'].includes(req.query.verdict)) {
      filter.verdict = req.query.verdict;
    }

    const [reports, total] = await Promise.all([
      Report.find(filter)
        .populate('userId', 'name email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('-buildableFootprint -edgeBreakdown')
        .lean(),
      Report.countDocuments(filter),
    ]);

    res.json({
      total,
      page,
      pages: Math.ceil(total / limit),
      reports,
    });
  } catch (err) {
    next(err);
  }
};

// ── Users ────────────────────────────────────────────────────────────────────

exports.listUsers = async (req, res, next) => {
  try {
    const users = await User.find()
      .select('-password')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ users });
  } catch (err) {
    next(err);
  }
};

exports.updateUserRole = async (req, res, next) => {
  try {
    const { role } = updateRoleSchema.parse(req.body);
    if (req.params.id === req.user.id && role !== 'admin') {
      return next(new AppError('CANNOT_DEMOTE_SELF', 'You cannot remove your own admin role', 400));
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    ).select('-password');

    if (!user) return next(new AppError('NOT_FOUND', 'User not found', 404));
    res.json(user);
  } catch (err) {
    if (err instanceof z.ZodError) {
      const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return next(new AppError('INVALID_REQUEST', 'Invalid role payload', 400, details));
    }
    next(err);
  }
};

// ── Regulatory Change Monitor ────────────────────────────────────────────────

exports.listRegulatoryChanges = async (req, res, next) => {
  try {
    const alerts = await RegulatoryAlert.find().sort({ checkedAt: -1 }).limit(50).lean();
    res.json({ alerts });
  } catch (err) {
    next(err);
  }
};

exports.runRegulatoryCheck = async (req, res, next) => {
  try {
    const summary = await checkRegulatorySources();
    res.json(summary);
  } catch (err) {
    next(err);
  }
};
