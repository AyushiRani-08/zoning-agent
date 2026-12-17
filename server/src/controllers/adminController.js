const { z } = require('zod');
const User = require('../models/User');
const Report = require('../models/Report');
const Rule = require('../models/Rule');
const Zone = require('../models/Zone');
const { AppError } = require('../utils/errors');
const { extractRuleFromBylawText } = require('../services/agent/ruleExtractor');

// ── Zod Schemas ──────────────────────────────────────────────────────────────

const createRuleSchema = z.object({
  zoneCode: z.string().min(1).trim(),
  zoneName: z.string().min(1).trim(),
  industryCategory: z.string().optional().default('Green & Orange industries'),
  permittedUses: z.array(z.string().trim().min(1)).min(1),
  conditionalUses: z.array(z.string().trim().min(1)).optional().default([]),
  far: z.number().positive(),
  minRoadWidthM: z.number().positive().optional().default(7.0),
  maxHeightM: z.number().positive().optional().default(18.3),
  groundCoveragePct: z.number().min(1).max(100).optional().default(60),
  setbacks: z.object({
    front: z.number().nonnegative(),
    side: z.number().nonnegative(),
    rear: z.number().nonnegative(),
  }),
  source: z.string().min(1).trim(),
  status: z.enum(['draft', 'active', 'archived']).optional().default('draft'),
  effectiveDate: z.string().optional(),
});

const updateRuleSchema = createRuleSchema.partial();

const extractRuleSchema = z.object({
  bylawText: z.string().min(20, 'Bylaw text must be at least 20 characters'),
  saveAsDraft: z.boolean().optional().default(false),
});

const createZoneSchema = z.object({
  code: z.string().min(1).trim(),
  name: z.string().min(1).trim(),
  region: z.string().min(1).trim().optional().default('Tamil Nadu'),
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
    const existing = await Rule.findOne({ zoneCode: data.zoneCode });
    if (existing) {
      return next(new AppError('DUPLICATE_ZONE_CODE', `A rule for zoneCode "${data.zoneCode}" already exists`, 409));
    }

    const rule = await Rule.create({
      ...data,
      ...(data.effectiveDate ? { effectiveDate: new Date(data.effectiveDate) } : {}),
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
    const rule = await Rule.findByIdAndUpdate(
      req.params.id,
      {
        ...data,
        ...(data.effectiveDate ? { effectiveDate: new Date(data.effectiveDate) } : {}),
      },
      { new: true, runValidators: true }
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
    const rule = await Rule.findByIdAndUpdate(
      req.params.id,
      { status: 'active' },
      { new: true }
    );
    if (!rule) return next(new AppError('NOT_FOUND', 'Rule not found', 404));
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
    const { bylawText, saveAsDraft } = extractRuleSchema.parse(req.body);
    const extracted = await extractRuleFromBylawText(bylawText);

    let savedRule = null;
    if (saveAsDraft) {
      const existing = await Rule.findOne({ zoneCode: extracted.zoneCode });
      if (existing) {
        return next(
          new AppError(
            'DUPLICATE_ZONE_CODE',
            `Extracted zoneCode "${extracted.zoneCode}" already exists. Edit the existing rule or save with a new zoneCode.`,
            409
          )
        );
      }
      savedRule = await Rule.create({
        zoneCode: extracted.zoneCode,
        zoneName: extracted.zoneName,
        far: extracted.far,
        groundCoveragePct: extracted.groundCoveragePct,
        maxHeightM: extracted.maxHeightM,
        minRoadWidthM: extracted.minRoadWidthM,
        setbacks: extracted.setbacks,
        permittedUses: extracted.permittedUses,
        conditionalUses: extracted.conditionalUses || [],
        source: extracted.source,
        status: 'draft',
      });
    }

    res.json({ extracted, savedRule });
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
    const zone = await Zone.create(data);
    res.status(201).json(zone);
  } catch (err) {
    if (err instanceof z.ZodError) {
      const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return next(new AppError('INVALID_REQUEST', 'Invalid zone payload', 400, details));
    }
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
