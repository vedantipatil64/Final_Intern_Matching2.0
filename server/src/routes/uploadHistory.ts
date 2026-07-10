import { Router } from 'express';
import { getPrisma } from '../lib/prisma';

const router = Router();
const prisma = getPrisma();

// GET /api/upload-history
router.get('/', async (req, res) => {
  try {
    const history = await prisma.uploadHistory.findMany({
      orderBy: { upload_time: 'desc' }
    });
    res.json(history);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch upload history' });
  }
});

// POST /api/upload-history
router.post('/', async (req, res) => {
  try {
    const { file_name, records_imported, status, module, uploaded_by } = req.body;
    const record = await prisma.uploadHistory.create({
      data: {
        file_name,
        records_imported: Number(records_imported || 0),
        status: status || 'Success',
        module: module || 'General',
        uploaded_by: uploaded_by || 'System Admin',
      }
    });
    res.json(record);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to log history' });
  }
});

// DELETE /api/upload-history/last
// Deletes all interns that were created by the most recent Excel upload.
// Only affects interns whose IDs were stored in that upload's intern_ids field.
// Manually created interns are never touched.
router.delete('/last', async (req, res) => {
  try {
    // Find the most recent Intern Master upload
    const last = await prisma.uploadHistory.findFirst({
      where: { module: 'Intern Master' },
      orderBy: { upload_time: 'desc' },
    });

    if (!last) {
      return res.status(404).json({ error: 'No upload history found for Intern Master.' });
    }

    // Parse the stored intern ID list
    let internIds: string[] = [];
    try {
      internIds = JSON.parse(last.intern_ids || '[]');
    } catch {
      internIds = [];
    }

    if (!Array.isArray(internIds) || internIds.length === 0) {
      // Remove the history entry even if no IDs were tracked (legacy record)
      await prisma.uploadHistory.delete({ where: { id: last.id } });
      return res.json({
        deleted: 0,
        file_name: last.file_name,
        upload_time: last.upload_time,
        message: 'No intern IDs were tracked for this upload. History entry cleared.',
      });
    }

    // Delete only the interns from that upload (cascade handles related records)
    const { count } = await prisma.intern.deleteMany({
      where: { id: { in: internIds } },
    });

    // Remove the upload history entry
    await prisma.uploadHistory.delete({ where: { id: last.id } });

    res.json({
      deleted: count,
      file_name: last.file_name,
      upload_time: last.upload_time,
    });
  } catch (error: any) {
    console.error('[Delete Last Upload]', error);
    res.status(500).json({ error: error.message || 'Failed to delete last upload' });
  }
});

export default router;
