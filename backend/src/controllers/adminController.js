import User from '../models/User.js';
import Profile from '../models/Profile.js';
import Movie from '../models/Movie.js';
import Series from '../models/Series.js';
import Episode from '../models/Episode.js';
import Progress from '../models/Progress.js';
import Watchlist from '../models/Watchlist.js';
import Session from '../models/Session.js';
import Subscription from '../models/Subscription.js';
import SubscriptionPlan from '../models/SubscriptionPlan.js';
import PaymentTransaction from '../models/PaymentTransaction.js';
import AuditLog from '../models/AuditLog.js';
import { ensureDefaultPlans } from '../services/billingService.js';

export const recordAuditLog = async ({ req, action, targetType, targetId = '', details = {} }) => {
  try {
    const adminId = req.user?._id || req.user?.id;
    if (!adminId) return;
    await AuditLog.create({
      adminId,
      adminEmail: req.user?.email || '',
      action,
      targetType,
      targetId: String(targetId || ''),
      details,
      ipAddress: req.ip || req.socket?.remoteAddress || '',
    });
  } catch (err) {
    console.error('AuditLog write error:', err.message);
  }
};

const parseDateRange = (startDate, endDate) => {
  const end = endDate ? new Date(`${endDate}T23:59:59.999Z`) : new Date();
  const start = startDate
    ? new Date(`${startDate}T00:00:00.000Z`)
    : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
  return {
    start: Number.isNaN(start.getTime()) ? new Date(Date.now() - 30 * 86400000) : start,
    end: Number.isNaN(end.getTime()) ? new Date() : end,
  };
};

const escapeCsv = (val) => {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const toCsv = (headers, rows) => {
  const headLine = headers.map(escapeCsv).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsv).join(','));
  return [headLine, ...bodyLines].join('\n');
};

// GET /api/admin/analytics - Comprehensive MongoDB aggregation analytics
export const getAnalyticsDashboard = async (req, res) => {
  try {
    const { start, end } = parseDateRange(req.query.startDate, req.query.endDate);
    const now = new Date();

    const [
      totalUsers,
      activeUserIds,
      totalProfiles,
      totalMovies,
      totalSeries,
      totalEpisodes,
      watchlistAdditions,
      popularMoviesAgg,
      popularSeriesAgg,
      topEpisodesAgg,
      viewingTrendsAgg,
      subscriptionDistAgg,
      revenueSummaryAgg,
      revenueTrendAgg,
      failedPaymentsList,
      recentLogins,
    ] = await Promise.all([
      User.countDocuments({}),
      Session.distinct('userId', { isActive: true, expiresAt: { $gt: now } }),
      Profile.countDocuments({}),
      Movie.countDocuments({}),
      Series.countDocuments({}),
      Episode.countDocuments({}),
      Watchlist.countDocuments({ createdAt: { $gte: start, $lte: end } }),

      // Top Movies by Progress views
      Progress.aggregate([
        { $match: { contentType: 'movie', updatedAt: { $gte: start, $lte: end } } },
        { $group: { _id: '$videoId', views: { $sum: 1 }, completions: { $sum: { $cond: ['$isCompleted', 1, 0] } } } },
        { $sort: { views: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'movies', localField: '_id', foreignField: '_id', as: 'movie' } },
        { $unwind: { path: '$movie', preserveNullAndEmptyArrays: false } },
        { $project: { _id: 1, title: '$movie.title', genre: '$movie.genre', views: 1, completions: 1 } },
      ]),

      // Top Series by Episode Progress views
      Progress.aggregate([
        { $match: { contentType: 'episode', seriesId: { $ne: null }, updatedAt: { $gte: start, $lte: end } } },
        { $group: { _id: '$seriesId', views: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'series', localField: '_id', foreignField: '_id', as: 'series' } },
        { $unwind: { path: '$series', preserveNullAndEmptyArrays: false } },
        { $project: { _id: 1, title: '$series.title', maturityRating: '$series.maturityRating', views: 1 } },
      ]),

      // Most-Watched Episodes
      Progress.aggregate([
        { $match: { contentType: 'episode', updatedAt: { $gte: start, $lte: end } } },
        { $group: { _id: '$videoId', views: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'episodes', localField: '_id', foreignField: '_id', as: 'episode' } },
        { $unwind: { path: '$episode', preserveNullAndEmptyArrays: false } },
        { $lookup: { from: 'series', localField: 'episode.seriesId', foreignField: '_id', as: 'series' } },
        { $unwind: { path: '$series', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            title: '$episode.title',
            seasonNumber: '$episode.seasonNumber',
            episodeNumber: '$episode.episodeNumber',
            seriesTitle: '$series.title',
            views: 1,
          },
        },
      ]),

      // Daily Viewing Trends
      Progress.aggregate([
        { $match: { lastPlayedAt: { $gte: start, $lte: end } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$lastPlayedAt' } },
            streams: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // Subscription Distribution
      Subscription.aggregate([
        {
          $group: {
            _id: { plan: '$planCode', status: '$status' },
            count: { $sum: 1 },
          },
        },
      ]),

      // Revenue Summary
      PaymentTransaction.aggregate([
        { $match: { createdAt: { $gte: start, $lte: end } } },
        {
          $group: {
            _id: '$status',
            totalAmount: { $sum: '$amountInr' },
            count: { $sum: 1 },
          },
        },
      ]),

      // Daily Revenue Trend (succeeded)
      PaymentTransaction.aggregate([
        { $match: { status: 'succeeded', createdAt: { $gte: start, $lte: end } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            revenue: { $sum: '$amountInr' },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // Recent Failed Payments
      PaymentTransaction.find({ status: 'failed', createdAt: { $gte: start, $lte: end } })
        .sort({ createdAt: -1 })
        .limit(8)
        .populate('userId', 'email name')
        .lean(),

      // Recent Login Activity (sanitized: never expose password/JWT/fingerprint)
      Session.find({ loginAt: { $gte: start, $lte: end } })
        .select('-deviceFingerprint')
        .sort({ loginAt: -1 })
        .limit(10)
        .populate('userId', 'email name role')
        .lean(),
    ]);

    const revByStatus = Object.fromEntries(
      revenueSummaryAgg.map((r) => [r._id, { totalAmount: r.totalAmount, count: r.count }])
    );

    res.json({
      range: { start: start.toISOString(), end: end.toISOString() },
      kpis: {
        totalUsers,
        activeUsers: activeUserIds.length,
        totalProfiles,
        totalMovies,
        totalSeries,
        totalEpisodes,
        watchlistAdditions,
        totalRevenueInr: revByStatus.succeeded?.totalAmount || 0,
        successfulPayments: revByStatus.succeeded?.count || 0,
        failedPayments: revByStatus.failed?.count || 0,
      },
      popularMovies: popularMoviesAgg,
      popularSeries: popularSeriesAgg,
      mostWatchedEpisodes: topEpisodesAgg,
      viewingTrends: viewingTrendsAgg.map((d) => ({ date: d._id, streams: d.streams })),
      revenueTrends: revenueTrendAgg.map((d) => ({ date: d._id, revenue: d.revenue, count: d.count })),
      subscriptionDistribution: subscriptionDistAgg.map((s) => ({
        plan: s._id.plan,
        status: s._id.status,
        count: s.count,
      })),
      recentFailedPayments: failedPaymentsList,
      recentLogins,
    });
  } catch (error) {
    console.error('Admin analytics error:', error);
    res.status(500).json({ message: 'Failed to load analytics' });
  }
};

// GET /api/admin/users - Paginated, searchable, sortable users table
export const getAdminUsers = async (req, res) => {
  try {
    const {
      search = '',
      role = '',
      sortBy = 'createdAt',
      order = 'desc',
      page = 1,
      limit = 10,
    } = req.query;

    const filter = {};
    if (search.trim()) {
      filter.$or = [
        { email: { $regex: search.trim(), $options: 'i' } },
        { name: { $regex: search.trim(), $options: 'i' } },
      ];
    }
    if (role && ['user', 'admin'].includes(role)) {
      filter.role = role;
    }

    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
    const allowedSort = ['createdAt', 'email', 'name', 'role'];
    const sortField = allowedSort.includes(sortBy) ? sortBy : 'createdAt';
    const sortDir = order === 'asc' ? 1 : -1;

    const totalItems = await User.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit));
    const boundedPage = Math.min(safePage, totalPages);

    const users = await User.find(filter)
      .select('-password')
      .sort({ [sortField]: sortDir })
      .skip((boundedPage - 1) * safeLimit)
      .limit(safeLimit)
      .lean();

    const userIds = users.map((u) => u._id);
    const [profileCounts, sessionCounts, subscriptions] = await Promise.all([
      Profile.aggregate([
        { $match: { userId: { $in: userIds } } },
        { $group: { _id: '$userId', count: { $sum: 1 } } },
      ]),
      Session.aggregate([
        { $match: { userId: { $in: userIds }, isActive: true, expiresAt: { $gt: new Date() } } },
        { $group: { _id: '$userId', count: { $sum: 1 } } },
      ]),
      Subscription.find({ userId: { $in: userIds } }).lean(),
    ]);

    const profMap = new Map(profileCounts.map((p) => [p._id.toString(), p.count]));
    const sessMap = new Map(sessionCounts.map((s) => [s._id.toString(), s.count]));
    const subMap = new Map(subscriptions.map((s) => [s.userId.toString(), s]));

    const enriched = users.map((u) => {
      const idStr = u._id.toString();
      const sub = subMap.get(idStr);
      return {
        ...u,
        profilesCount: profMap.get(idStr) || 0,
        activeSessionsCount: sessMap.get(idStr) || 0,
        subscriptionInfo: sub || u.subscription || { planCode: 'none', status: 'unpaid' },
      };
    });

    res.json({
      users: enriched,
      page: boundedPage,
      limit: safeLimit,
      totalItems,
      totalPages,
    });
  } catch (error) {
    console.error('Admin get users error:', error);
    res.status(500).json({ message: 'Failed to load users' });
  }
};

// PATCH /api/admin/users/:userId/role
export const updateUserRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role } = req.body;
    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Role must be user or admin' });
    }
    if (userId === req.user._id.toString() && role !== 'admin') {
      return res.status(400).json({ message: 'Cannot remove your own admin privileges' });
    }

    const updated = await User.findByIdAndUpdate(
      userId,
      { $set: { role } },
      { new: true }
    ).select('-password');
    if (!updated) return res.status(404).json({ message: 'User not found' });

    await recordAuditLog({
      req,
      action: 'USER_ROLE_UPDATE',
      targetType: 'User',
      targetId: userId,
      details: { email: updated.email, newRole: role },
    });

    res.json({ message: `Updated ${updated.email} role to ${role}`, user: updated });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({ message: 'Failed to update user role' });
  }
};

// GET /api/admin/users/:userId/sessions
export const getUserSessionsAdmin = async (req, res) => {
  try {
    const { userId } = req.params;
    const sessions = await Session.find({ userId })
      .select('-deviceFingerprint')
      .sort({ loginAt: -1 })
      .limit(20)
      .lean();
    res.json({ sessions });
  } catch (error) {
    console.error('Admin get user sessions error:', error);
    res.status(500).json({ message: 'Failed to load user sessions' });
  }
};

// DELETE /api/admin/sessions/:sessionId
export const revokeSessionAdmin = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = await Session.findByIdAndUpdate(
      sessionId,
      { $set: { isActive: false, logoutAt: new Date() } },
      { new: true }
    ).select('-deviceFingerprint');

    if (!session) return res.status(404).json({ message: 'Session not found' });

    await recordAuditLog({
      req,
      action: 'SESSION_REVOKE',
      targetType: 'Session',
      targetId: sessionId,
      details: { targetUserId: session.userId, browser: session.browser, os: session.os },
    });

    res.json({ message: 'Session revoked by administrator', session });
  } catch (error) {
    console.error('Admin revoke session error:', error);
    res.status(500).json({ message: 'Failed to revoke session' });
  }
};

// GET /api/admin/profiles
export const getAdminProfiles = async (req, res) => {
  try {
    const { search = '', page = 1, limit = 12 } = req.query;
    const filter = search.trim() ? { name: { $regex: search.trim(), $options: 'i' } } : {};
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));

    const totalItems = await Profile.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit));
    const boundedPage = Math.min(safePage, totalPages);

    const profiles = await Profile.find(filter)
      .populate('userId', 'email name role')
      .sort({ createdAt: -1 })
      .skip((boundedPage - 1) * safeLimit)
      .limit(safeLimit)
      .lean();

    res.json({ profiles, page: boundedPage, totalPages, totalItems });
  } catch (error) {
    console.error('Admin get profiles error:', error);
    res.status(500).json({ message: 'Failed to load profiles' });
  }
};

// GET /api/admin/plans & PUT /api/admin/plans/:planId
export const getAdminPlans = async (req, res) => {
  try {
    await ensureDefaultPlans();
    const plans = await SubscriptionPlan.find({}).sort({ priceInr: 1 }).lean();
    res.json({ plans });
  } catch (error) {
    console.error('Admin get plans error:', error);
    res.status(500).json({ message: 'Failed to load plans' });
  }
};

export const updateAdminPlan = async (req, res) => {
  try {
    const { planId } = req.params;
    const updates = {};
    if (req.body.name !== undefined) updates.name = String(req.body.name).trim();
    if (req.body.priceInr !== undefined) updates.priceInr = Math.max(0, Number(req.body.priceInr));
    if (req.body.maxQuality !== undefined) updates.maxQuality = req.body.maxQuality;
    if (req.body.maxConcurrentDevices !== undefined) {
      updates.maxConcurrentDevices = Math.max(1, Number(req.body.maxConcurrentDevices));
    }
    if (req.body.isActive !== undefined) updates.isActive = Boolean(req.body.isActive);

    const plan = await SubscriptionPlan.findByIdAndUpdate(
      planId,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!plan) return res.status(404).json({ message: 'Plan not found' });

    await recordAuditLog({
      req,
      action: 'PLAN_UPDATE',
      targetType: 'SubscriptionPlan',
      targetId: planId,
      details: { code: plan.code, updates },
    });

    res.json({ message: `Updated ${plan.name} plan`, plan });
  } catch (error) {
    console.error('Admin update plan error:', error);
    res.status(500).json({ message: 'Failed to update plan' });
  }
};

// GET /api/admin/payments
export const getAdminPayments = async (req, res) => {
  try {
    const { status = '', plan = '', search = '', page = 1, limit = 12 } = req.query;
    const filter = {};
    if (status && ['created', 'succeeded', 'failed', 'refunded'].includes(status)) {
      filter.status = status;
    }
    if (plan && ['basic', 'standard', 'premium'].includes(plan)) {
      filter.planCode = plan;
    }
    if (search.trim()) {
      filter.$or = [
        { orderId: { $regex: search.trim(), $options: 'i' } },
        { receiptNumber: { $regex: search.trim(), $options: 'i' } },
        { paymentId: { $regex: search.trim(), $options: 'i' } },
      ];
    }

    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
    const totalItems = await PaymentTransaction.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit));
    const boundedPage = Math.min(safePage, totalPages);

    const payments = await PaymentTransaction.find(filter)
      .populate('userId', 'email name')
      .sort({ createdAt: -1 })
      .skip((boundedPage - 1) * safeLimit)
      .limit(safeLimit)
      .lean();

    res.json({ payments, page: boundedPage, totalPages, totalItems });
  } catch (error) {
    console.error('Admin get payments error:', error);
    res.status(500).json({ message: 'Failed to load payment transactions' });
  }
};

// GET /api/admin/audit-logs
export const getAuditLogs = async (req, res) => {
  try {
    const { action = '', page = 1, limit = 15 } = req.query;
    const filter = action.trim() ? { action: { $regex: action.trim(), $options: 'i' } } : {};
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));

    const totalItems = await AuditLog.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit));
    const boundedPage = Math.min(safePage, totalPages);

    const logs = await AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((boundedPage - 1) * safeLimit)
      .limit(safeLimit)
      .lean();

    res.json({ logs, page: boundedPage, totalPages, totalItems });
  } catch (error) {
    console.error('Get audit logs error:', error);
    res.status(500).json({ message: 'Failed to load audit logs' });
  }
};

// GET /api/admin/export/:resource - Download CSV report (users, payments, audit-logs)
export const exportAdminCsv = async (req, res) => {
  try {
    const { resource } = req.params;
    const { start, end } = parseDateRange(req.query.startDate, req.query.endDate);
    let csv = '';
    let filename = `${resource}-export.csv`;

    if (resource === 'users') {
      const users = await User.find({}).select('-password').sort({ createdAt: -1 }).lean();
      csv = toCsv(
        ['ID', 'Name', 'Email', 'Role', 'Plan', 'Sub Status', 'Created At'],
        users.map((u) => [
          u._id,
          u.name || '',
          u.email,
          u.role,
          u.subscription?.plan || 'none',
          u.subscription?.status || 'unpaid',
          u.createdAt?.toISOString() || '',
        ])
      );
    } else if (resource === 'payments') {
      const txs = await PaymentTransaction.find({ createdAt: { $gte: start, $lte: end } })
        .populate('userId', 'email name')
        .sort({ createdAt: -1 })
        .lean();
      csv = toCsv(
        ['Date', 'User Email', 'Plan', 'Action', 'Amount INR', 'Status', 'Receipt #', 'Order ID', 'Failure Reason'],
        txs.map((t) => [
          t.createdAt?.toISOString() || '',
          t.userId?.email || '',
          t.planCode,
          t.actionType,
          t.amountInr,
          t.status,
          t.receiptNumber || '',
          t.orderId,
          t.failureReason || '',
        ])
      );
    } else if (resource === 'audit-logs') {
      const logs = await AuditLog.find({ createdAt: { $gte: start, $lte: end } })
        .sort({ createdAt: -1 })
        .limit(500)
        .lean();
      csv = toCsv(
        ['Timestamp', 'Admin Email', 'Action', 'Target Type', 'Target ID', 'IP Address', 'Details'],
        logs.map((l) => [
          l.createdAt?.toISOString() || '',
          l.adminEmail,
          l.action,
          l.targetType,
          l.targetId,
          l.ipAddress,
          JSON.stringify(l.details || {}),
        ])
      );
    } else {
      return res.status(400).json({ message: 'Unsupported export resource' });
    }

    await recordAuditLog({
      req,
      action: 'CSV_EXPORT',
      targetType: resource,
      details: { start: start.toISOString(), end: end.toISOString() },
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  } catch (error) {
    console.error('Admin CSV export error:', error);
    res.status(500).json({ message: 'Failed to export CSV' });
  }
};
