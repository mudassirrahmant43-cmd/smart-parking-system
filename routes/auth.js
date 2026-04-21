const express = require('express');
const { google } = require('googleapis');
const router = express.Router();

// Create OAuth2 client
function getOAuth2Client() {
    return new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI
    );
}

// Generate Google OAuth URL
router.get('/google', (req, res) => {
    const oauth2Client = getOAuth2Client();

    const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent',
        scope: [
            'https://www.googleapis.com/auth/userinfo.email',
            'https://www.googleapis.com/auth/userinfo.profile',
            'https://www.googleapis.com/auth/drive.file'
        ]
    });

    res.redirect(authUrl);
});

// Google OAuth callback
router.get('/google/callback', async (req, res) => {
    const { code } = req.query;

    if (!code) {
        return res.redirect('/admin?error=no_code');
    }

    try {
        const oauth2Client = getOAuth2Client();
        const { tokens } = await oauth2Client.getToken(code);
        oauth2Client.setCredentials(tokens);

        // Get user info
        const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
        const { data: userInfo } = await oauth2.userinfo.get();

        // Check if user is the admin
        const adminEmail = process.env.ADMIN_EMAIL;
        if (adminEmail && userInfo.email !== adminEmail) {
            return res.redirect('/admin?error=unauthorized&email=' + encodeURIComponent(userInfo.email));
        }

        // Store tokens and user info in session
        req.session.tokens = tokens;
        req.session.user = {
            email: userInfo.email,
            name: userInfo.name,
            picture: userInfo.picture
        };
        req.session.isAdmin = true;

        res.redirect('/admin/dashboard');
    } catch (error) {
        console.error('OAuth callback error:', error.message);
        res.redirect('/admin?error=auth_failed');
    }
});

// Check auth status
router.get('/status', (req, res) => {
    if (req.session.isAdmin && req.session.user) {
        res.json({
            authenticated: true,
            user: req.session.user
        });
    } else {
        res.json({ authenticated: false });
    }
});

// Logout
router.get('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) console.error('Session destroy error:', err);
        res.redirect('/admin');
    });
});

module.exports = router;
