import { Router } from 'express';
import prisma from '../../lib/prisma';
import { ok, fail } from '../../lib/response';

export const logsRouter = Router();

// GET /api/logs/stats - Aggregate stats for today
logsRouter.get('/stats', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [logs, totalMessages] = await Promise.all([
      prisma.aiLog.findMany({ where: { createdAt: { gte: today } } }),
      prisma.message.count({ where: { createdAt: { gte: today } } }),
    ]);

    const aiHandled = logs.length; // số lượt AI thực xử lý (= số dòng AiLog)
    const totalHandoffs = logs.filter(log => log.handoff).length;
    const totalErrors = logs.filter(log => log.errorCode !== null).length;

    let avgConfidence = 0;
    let avgLatency = 0;

    if (aiHandled > 0) {
      const validConfidenceLogs = logs.filter(log => log.confidence !== null);
      const confidenceSum = validConfidenceLogs.reduce((sum, log) => sum + Number(log.confidence || 0), 0);
      avgConfidence = validConfidenceLogs.length > 0 ? confidenceSum / validConfidenceLogs.length : 0;

      const validLatencyLogs = logs.filter(log => log.latencyMs !== null);
      const latencySum = validLatencyLogs.reduce((sum, log) => sum + (log.latencyMs || 0), 0);
      avgLatency = validLatencyLogs.length > 0 ? latencySum / validLatencyLogs.length : 0;
    }

    return ok(res, {
      totalMessages, // tổng mọi tin nhắn hôm nay (mọi senderType)
      aiHandled,
      totalHandoffs,
      totalErrors,
      avgConfidence: Number(avgConfidence.toFixed(2)),
      avgLatency: Math.round(avgLatency),
    });
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy thống kê logs:', error);
    return fail(res, 'GET_LOGS_STATS_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// GET /api/logs - List all AI logs with pagination
logsRouter.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      prisma.aiLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          conversation: {
            select: {
              customerName: true,
            },
          },
        },
      }),
      prisma.aiLog.count(),
    ]);

    return ok(res, {
      logs,
      pagination: {
        page,
        limit,
        total,
      },
    });
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy danh sách logs:', error);
    return fail(res, 'GET_LOGS_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

export default logsRouter;
