import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { llmEnabled } from '../services/llm.js';
import { readEml } from '../services/emailDraft.js';
import { extractEvent } from '../services/emailParser.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

const handleUpload = (req, res, next) =>
  upload.single('file')(req, res, (err) => (err ? res.status(400).json({ error: `Upload failed: ${err.message}` }) : next()));

// Accepts JSON { "text": "..." } or multipart with a .eml file in field "file".
// Returns a draft to prefill the form. Nothing is saved here.
router.post(
  '/',
  requireAuth,
  handleUpload,
  asyncHandler(async (req, res) => {
    let emailText = String(req.body?.text || '');
    if (req.file) emailText = await readEml(req.file.buffer);
    emailText = emailText.trim();

    if (!emailText) return res.status(400).json({ error: 'Send the email as "text" or upload a .eml file as "file"' });
    if (!llmEnabled()) {
      return res.status(503).json({ error: 'Email reading needs GROQ_API_KEY and GROQ_MODEL. You can still fill the form by hand.' });
    }

    let result;
    try {
      result = await extractEvent(emailText);
    } catch (err) {
      console.error('Email parsing failed:', err.message);
      return res.status(502).json({ error: 'Could not read the email right now. Please fill the form by hand.' });
    }
    if (result.empty) return res.status(422).json({ error: 'No event details found in that email.' });

    res.json({ draft: result.draft, missing: result.missing, sourceEmail: emailText.slice(0, 8000) });
  })
);

export default router;
