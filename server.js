// ─── TrustIn Secure API Proxy Server ───
// Keeps the Google Apps Script URL hidden from browser clients.
// Forms POST to /api/submit → this server forwards to Google server-side.

require('dotenv').config();
const express = require('express');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const GOOGLE_SCRIPT_URL = process.env.GOOGLE_SCRIPT_URL;

if (!GOOGLE_SCRIPT_URL) {
    console.error('❌  GOOGLE_SCRIPT_URL is not set in .env — exiting.');
    process.exit(1);
}

// ─── Middleware ───────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));           // support CV base64 uploads
app.use(express.urlencoded({ extended: true }));

// Serve static HTML/CSS/JS files from the project root
app.use(express.static(path.join(__dirname), {
    extensions: ['html'],                             // allow /contact → contact.html
    index: 'index.html'
}));

// ─── Rate Limiting ───────────────────────────────────────────────────
// Max 15 form submissions per IP every 15 minutes
const submitLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,      // 15 minutes
    max: 15,                        // limit each IP
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        error: 'Too many submissions from this IP. Please try again in 15 minutes.'
    }
});

// ─── API Proxy Endpoint ──────────────────────────────────────────────
app.post('/api/submit', submitLimiter, async (req, res) => {
    try {
        const payload = req.body;

        // Basic validation — must have a formType
        if (!payload || !payload.formType) {
            return res.status(400).json({
                success: false,
                error: 'Missing form data or formType.'
            });
        }

        // Forward to Google Apps Script (server-side — URL never reaches browser)
        const response = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            redirect: 'follow'    // Apps Script redirects on exec
        });

        // Google Apps Script returns various status codes; treat 2xx/3xx as success
        if (response.ok || response.status === 302) {
            return res.json({ success: true, message: 'Submission received.' });
        } else {
            console.error('Google Script error:', response.status, await response.text().catch(() => ''));
            return res.status(502).json({
                success: false,
                error: 'Failed to process submission. Please try again.'
            });
        }
    } catch (err) {
        console.error('Proxy error:', err.message);
        return res.status(500).json({
            success: false,
            error: 'Server error. Please try again or email marcus@trust-in.co.uk'
        });
    }
});

// ─── Start Server ────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`\n  ✅  TrustIn server running at http://localhost:${PORT}`);
    console.log(`  📋  API proxy active at /api/submit`);
    console.log(`  🔒  Google Script URL is hidden from clients\n`);
});
