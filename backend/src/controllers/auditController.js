import { isConfigured, supabase, localStore } from '../config/supabase.js';
import {
  getEventCategory,
  recordAuditEvent,
  generateCsvReport,
  generatePdfReport
} from '../services/auditService.js';

function applyTextSearchAndCategory(items, { category, search }) {
  return items.filter((evt) => {
    const evtCat = evt.event_category || getEventCategory(evt.event_type);
    if (category && category !== 'ALL' && evtCat !== category.toUpperCase()) {
      return false;
    }
    if (search) {
      const s = search.trim().toLowerCase();
      const matchType = (evt.event_type || '').toLowerCase().includes(s);
      const matchCat = evtCat.toLowerCase().includes(s);
      const matchStatus = (evt.event_status || '').toLowerCase().includes(s);
      const matchMeta = JSON.stringify(evt.safe_metadata || {}).toLowerCase().includes(s);
      if (!matchType && !matchCat && !matchStatus && !matchMeta) return false;
    }
    return true;
  });
}

async function fetchUserPersonalActivities(userId, { archived = 'false', event_type, category, event_status, search, limit = 200 } = {}) {
  let items = [];
  const maxLimit = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 1000);

  if (isConfigured && supabase) {
    let query = supabase
      .from('personal_activity_history')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(maxLimit);

    if (archived === 'true') query = query.eq('is_archived', true);
    else if (archived === 'false') query = query.eq('is_archived', false);

    if (event_type && event_type !== 'ALL') query = query.eq('event_type', event_type);
    if (event_status && event_status !== 'ALL') query = query.eq('event_status', event_status);

    const { data, error } = await query;
    if (error) throw error;
    items = data || [];
  } else {
    const archivedFilter = archived === 'true' ? true : archived === 'false' ? false : undefined;
    items = await localStore.getPersonalActivities({
      userId,
      archived: archivedFilter,
      eventType: event_type && event_type !== 'ALL' ? event_type : undefined,
      eventStatus: event_status && event_status !== 'ALL' ? event_status : undefined
    });
    items = items.slice(0, maxLimit);
  }

  const enriched = items.map(evt => ({
    ...evt,
    event_category: evt.event_category || getEventCategory(evt.event_type)
  }));

  return applyTextSearchAndCategory(enriched, { category, search });
}

/**
 * Layer 1: Get authenticated user's personal activity history
 */
export async function getPersonalActivity(req, res) {
  try {
    const userId = req.user.id;
    const { archived = 'false', event_type, category, event_status, search, limit } = req.query;

    const activities = await fetchUserPersonalActivities(userId, {
      archived,
      event_type,
      category,
      event_status,
      search,
      limit
    });

    // Also provide active/archived counts for tabs (user-isolated)
    let activeCount = 0;
    let archivedCount = 0;
    if (isConfigured && supabase) {
      const [{ count: aCount }, { count: arCount }] = await Promise.all([
        supabase.from('personal_activity_history').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('is_archived', false),
        supabase.from('personal_activity_history').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('is_archived', true)
      ]);
      activeCount = aCount || 0;
      archivedCount = arCount || 0;
    } else {
      const allUserItems = await localStore.getPersonalActivities({ userId });
      activeCount = allUserItems.filter(i => !i.is_archived).length;
      archivedCount = allUserItems.filter(i => i.is_archived).length;
    }

    return res.json({
      success: true,
      activities,
      counts: {
        active: activeCount,
        archived: archivedCount,
        total: activeCount + archivedCount
      }
    });
  } catch (err) {
    console.error('Get personal activity error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Layer 2: Get authenticated user's immutable protected security audit trail (READ-ONLY)
 */
export async function getProtectedAuditTrail(req, res) {
  try {
    const userId = req.user.id;
    const { event_type, category, event_status, search, limit = 200 } = req.query;
    const maxLimit = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 1000);

    let events = [];
    if (isConfigured && supabase) {
      let query = supabase
        .from('security_events')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(maxLimit);

      if (event_type && event_type !== 'ALL') query = query.eq('event_type', event_type);
      if (event_status && event_status !== 'ALL') query = query.eq('event_status', event_status);

      const { data, error } = await query;
      if (error) throw error;
      events = data || [];
    } else {
      events = await localStore.getSecurityEvents({
        userId,
        eventType: event_type && event_type !== 'ALL' ? event_type : undefined,
        eventStatus: event_status && event_status !== 'ALL' ? event_status : undefined
      });
      events = events.slice(0, maxLimit);
    }

    const enriched = events.map(evt => ({
      ...evt,
      event_category: evt.event_category || getEventCategory(evt.event_type),
      is_protected: true
    }));

    const filtered = applyTextSearchAndCategory(enriched, { category, search });

    return res.json({
      success: true,
      events: filtered,
      total: filtered.length
    });
  } catch (err) {
    console.error('Get protected audit trail error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Layer 1: Archive single personal activity event
 */
export async function archivePersonalEvent(req, res) {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const now = new Date().toISOString();

    if (isConfigured && supabase) {
      const { data, error } = await supabase
        .from('personal_activity_history')
        .update({ is_archived: true, archived_at: now })
        .eq('id', id)
        .eq('user_id', userId)
        .select()
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        return res.status(404).json({ success: false, error: 'Personal activity event not found or unauthorized.' });
      }
    } else {
      const existing = (await localStore.getPersonalActivities({ userId })).find(e => e.id === id);
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Personal activity event not found or unauthorized.' });
      }
      await localStore.archivePersonalActivities(userId, [id]);
    }

    await recordAuditEvent({
      userId,
      eventType: 'AUDIT_EVENT_ARCHIVED',
      eventStatus: 'INFO',
      safeMetadata: { personal_event_id: id, count: 1 },
      recordPersonal: false
    });

    return res.json({ success: true, message: 'Activity event archived.' });
  } catch (err) {
    console.error('Archive event error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Layer 1: Bulk archive selected personal activity events
 */
export async function bulkArchivePersonalEvents(req, res) {
  try {
    const userId = req.user.id;
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one event to archive.' });
    }

    let archivedCount = 0;
    const now = new Date().toISOString();

    if (isConfigured && supabase) {
      const { data, error } = await supabase
        .from('personal_activity_history')
        .update({ is_archived: true, archived_at: now })
        .eq('user_id', userId)
        .in('id', ids)
        .select('id');

      if (error) throw error;
      archivedCount = data?.length || 0;
    } else {
      const updated = await localStore.archivePersonalActivities(userId, ids);
      archivedCount = updated.length;
    }

    if (archivedCount === 0) {
      return res.status(404).json({ success: false, error: 'No matching personal activity events found.' });
    }

    await recordAuditEvent({
      userId,
      eventType: 'AUDIT_EVENT_ARCHIVED',
      eventStatus: 'INFO',
      safeMetadata: { count: archivedCount },
      recordPersonal: false
    });

    return res.json({ success: true, archived_count: archivedCount, message: `Archived ${archivedCount} event(s).` });
  } catch (err) {
    console.error('Bulk archive error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Layer 1: Restore single archived personal activity event
 */
export async function restorePersonalEvent(req, res) {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    if (isConfigured && supabase) {
      const { data, error } = await supabase
        .from('personal_activity_history')
        .update({ is_archived: false, archived_at: null })
        .eq('id', id)
        .eq('user_id', userId)
        .select()
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        return res.status(404).json({ success: false, error: 'Archived activity event not found or unauthorized.' });
      }
    } else {
      const existing = (await localStore.getPersonalActivities({ userId })).find(e => e.id === id);
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Archived activity event not found or unauthorized.' });
      }
      await localStore.restorePersonalActivities(userId, [id]);
    }

    await recordAuditEvent({
      userId,
      eventType: 'AUDIT_EVENT_RESTORED',
      eventStatus: 'INFO',
      safeMetadata: { personal_event_id: id, count: 1 },
      recordPersonal: false
    });

    return res.json({ success: true, message: 'Activity event restored to personal history.' });
  } catch (err) {
    console.error('Restore event error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Layer 1: Bulk restore selected archived events
 */
export async function bulkRestorePersonalEvents(req, res) {
  try {
    const userId = req.user.id;
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one archived event to restore.' });
    }

    let restoredCount = 0;
    if (isConfigured && supabase) {
      const { data, error } = await supabase
        .from('personal_activity_history')
        .update({ is_archived: false, archived_at: null })
        .eq('user_id', userId)
        .in('id', ids)
        .select('id');

      if (error) throw error;
      restoredCount = data?.length || 0;
    } else {
      const updated = await localStore.restorePersonalActivities(userId, ids);
      restoredCount = updated.length;
    }

    if (restoredCount === 0) {
      return res.status(404).json({ success: false, error: 'No matching archived events found.' });
    }

    await recordAuditEvent({
      userId,
      eventType: 'AUDIT_EVENT_RESTORED',
      eventStatus: 'INFO',
      safeMetadata: { count: restoredCount },
      recordPersonal: false
    });

    return res.json({ success: true, restored_count: restoredCount, message: `Restored ${restoredCount} event(s).` });
  } catch (err) {
    console.error('Bulk restore error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Layer 1: Delete individual event from personal history (Layer 2 remains intact)
 */
export async function deletePersonalEvent(req, res) {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    let deletedCount = 0;
    if (isConfigured && supabase) {
      const { data, error } = await supabase
        .from('personal_activity_history')
        .delete()
        .eq('id', id)
        .eq('user_id', userId)
        .select('id');

      if (error) throw error;
      deletedCount = data?.length || 0;
    } else {
      deletedCount = await localStore.deletePersonalActivities(userId, [id]);
    }

    if (deletedCount === 0) {
      return res.status(404).json({ success: false, error: 'Personal activity event not found or unauthorized.' });
    }

    await recordAuditEvent({
      userId,
      eventType: 'AUDIT_EVENT_DELETED',
      eventStatus: 'INFO',
      safeMetadata: { personal_event_id: id, layer2_preserved: true },
      recordPersonal: false
    });

    return res.json({
      success: true,
      message: 'Event deleted from your personal activity history. Protected security audit evidence remains preserved.'
    });
  } catch (err) {
    console.error('Delete personal event error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Layer 1: Bulk delete selected events from personal history (Layer 2 remains intact)
 */
export async function bulkDeletePersonalEvents(req, res) {
  try {
    const userId = req.user.id;
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one event to delete.' });
    }

    let deletedCount = 0;
    if (isConfigured && supabase) {
      const { data, error } = await supabase
        .from('personal_activity_history')
        .delete()
        .eq('user_id', userId)
        .in('id', ids)
        .select('id');

      if (error) throw error;
      deletedCount = data?.length || 0;
    } else {
      deletedCount = await localStore.deletePersonalActivities(userId, ids);
    }

    if (deletedCount === 0) {
      return res.status(404).json({ success: false, error: 'No matching personal activity events found.' });
    }

    await recordAuditEvent({
      userId,
      eventType: 'AUDIT_EVENT_DELETED',
      eventStatus: 'INFO',
      safeMetadata: { deleted_count: deletedCount, layer2_preserved: true },
      recordPersonal: false
    });

    return res.json({
      success: true,
      deleted_count: deletedCount,
      message: `Deleted ${deletedCount} event(s) from personal history.`
    });
  } catch (err) {
    console.error('Bulk delete error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Layer 1: Clear authenticated user's personal activity history (Layer 2 & other users remain intact)
 */
export async function clearMyPersonalHistory(req, res) {
  try {
    const userId = req.user.id;
    const scope = req.query.scope || 'all';
    if (!['active', 'archived', 'all'].includes(scope)) {
      return res.status(400).json({ success: false, error: 'History scope must be active, archived, or all.' });
    }

    let clearedCount = 0;
    if (isConfigured && supabase) {
      let query = supabase
        .from('personal_activity_history')
        .delete()
        .eq('user_id', userId);

      if (scope === 'active') query = query.eq('is_archived', false);
      else if (scope === 'archived') query = query.eq('is_archived', true);

      const { data, error } = await query.select('id');
      if (error) throw error;
      clearedCount = data?.length || 0;
    } else {
      clearedCount = await localStore.clearPersonalHistory(userId, scope);
    }

    await recordAuditEvent({
      userId,
      eventType: 'AUDIT_HISTORY_CLEARED',
      eventStatus: 'WARNING',
      safeMetadata: { scope, cleared_count: clearedCount, layer2_preserved: true },
      recordPersonal: false
    });

    return res.json({
      success: true,
      cleared_count: clearedCount,
      message: `Cleared ${clearedCount} personal activity record(s). Protected security audit trail remains intact.`
    });
  } catch (err) {
    console.error('Clear history error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Layer 1: Export authenticated user's own personal activity history as CSV or PDF
 */
export async function exportPersonalHistory(req, res) {
  try {
    const userId = req.user.id;
    const format = (req.query.format || 'csv').toLowerCase();
    if (!['csv', 'pdf'].includes(format)) {
      return res.status(400).json({ success: false, error: 'Export format must be csv or pdf.' });
    }

    const { archived = 'all', event_type, category, event_status, search } = req.query;
    const activities = await fetchUserPersonalActivities(userId, {
      archived,
      event_type,
      category,
      event_status,
      search,
      limit: 1000
    });

    const scopeLabel = archived === 'true' ? 'Archived' : archived === 'false' ? 'Active' : 'All Personal Activity';
    const stamp = new Date().toISOString().slice(0, 10);

    await recordAuditEvent({
      userId,
      eventType: 'AUDIT_EXPORTED',
      eventStatus: 'INFO',
      safeMetadata: { format: format.toUpperCase(), scope: scopeLabel, record_count: activities.length },
      recordPersonal: false
    });

    if (format === 'csv') {
      const csvContent = generateCsvReport(activities);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="privacloud-activity-${stamp}.csv"`);
      return res.send(csvContent);
    }

    const pdfBuffer = generatePdfReport(activities, {
      userEmail: req.user.email || userId,
      scopeLabel
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="privacloud-activity-${stamp}.pdf"`);
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('Export activity error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Explicit protection guard: Layer 2 Protected Security Audit Trail cannot be modified or deleted by any user
 */
export function rejectProtectedModification(req, res) {
  return res.status(403).json({
    success: false,
    error: 'Access Denied: Layer 2 Protected Security Audit Trail records are immutable and cannot be modified or deleted.'
  });
}
