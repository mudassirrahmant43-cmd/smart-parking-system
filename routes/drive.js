const express = require('express');
const { google } = require('googleapis');
const router = express.Router();

// Middleware: Check admin authentication
function requireAdmin(req, res, next) {
    if (req.session.isAdmin && req.session.tokens) {
        // Store tokens globally for form submissions to use
        global.adminTokens = req.session.tokens;
        next();
    } else {
        res.status(401).json({ error: 'Authentication required. Please log in as admin.' });
    }
}

// Helper: get Drive client
function getDriveClient(tokens) {
    const oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI
    );
    oauth2Client.setCredentials(tokens);
    return google.drive({ version: 'v3', auth: oauth2Client });
}

// List files from Smart Parking Requirements folder (all role subfolders)
router.get('/files', requireAdmin, async (req, res) => {
    try {
        const drive = getDriveClient(req.session.tokens);

        // Find main folder
        const folderResponse = await drive.files.list({
            q: "name='Smart Parking Requirements' and mimeType='application/vnd.google-apps.folder' and trashed=false",
            fields: 'files(id, name)',
            spaces: 'drive'
        });

        if (folderResponse.data.files.length === 0) {
            return res.json({ files: [], totalCount: 0, message: 'No submissions yet' });
        }

        const mainFolderId = folderResponse.data.files[0].id;

        // Get all role subfolders
        const subfolderResponse = await drive.files.list({
            q: `'${mainFolderId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
            fields: 'files(id, name)',
            spaces: 'drive'
        });

        const subfolderIds = subfolderResponse.data.files.map(f => f.id);
        if (subfolderIds.length === 0) {
            return res.json({ files: [], totalCount: 0, message: 'No submissions yet' });
        }

        // List files from ALL role subfolders
        const searchQuery = req.query.search || '';
        const parentQueries = subfolderIds.map(id => `'${id}' in parents`).join(' or ');
        let query = `(${parentQueries}) and trashed=false and mimeType='application/pdf'`;
        if (searchQuery) {
            query += ` and name contains '${searchQuery.replace(/'/g, "\\'")}'`;
        }

        const filesResponse = await drive.files.list({
            q: query,
            fields: 'files(id, name, createdTime, description, webViewLink, webContentLink, size, parents)',
            orderBy: 'createdTime desc',
            pageSize: 50
        });

        // Build a parentId → role name map
        const folderRoleMap = {};
        subfolderResponse.data.files.forEach(f => { folderRoleMap[f.id] = f.name; });

        const files = filesResponse.data.files.map(file => {
            // Get role from parent folder name, fallback to filename parsing
            const parentId = file.parents ? file.parents[0] : null;
            const role = folderRoleMap[parentId] || file.name.split('_')[0] || 'Unknown';

            return {
                id: file.id,
                name: file.name,
                role: role,
                createdTime: file.createdTime,
                description: file.description || '',
                viewLink: file.webViewLink,
                downloadLink: `https://drive.google.com/uc?export=download&id=${file.id}`,
                size: file.size
            };
        });

        res.json({
            files,
            totalCount: files.length
        });
    } catch (error) {
        console.error('Drive files list error:', error.message);

        if (error.message.includes('invalid_grant') || error.message.includes('Token')) {
            return res.status(401).json({
                error: 'Session expired. Please log in again.',
                expired: true
            });
        }

        res.status(500).json({ error: 'Failed to load files from Google Drive.' });
    }
});

// Get file view link (opens in browser)
router.get('/view/:fileId', requireAdmin, async (req, res) => {
    try {
        const drive = getDriveClient(req.session.tokens);
        const file = await drive.files.get({
            fileId: req.params.fileId,
            fields: 'webViewLink'
        });
        res.json({ viewLink: file.data.webViewLink });
    } catch (error) {
        console.error('File view error:', error.message);
        res.status(500).json({ error: 'Failed to get file view link.' });
    }
});

// Download file
router.get('/download/:fileId', requireAdmin, async (req, res) => {
    try {
        const drive = getDriveClient(req.session.tokens);

        // Get file metadata
        const fileMeta = await drive.files.get({
            fileId: req.params.fileId,
            fields: 'name'
        });

        // Download file content
        const response = await drive.files.get({
            fileId: req.params.fileId,
            alt: 'media'
        }, { responseType: 'stream' });

        res.setHeader('Content-Disposition', `attachment; filename="${fileMeta.data.name}"`);
        res.setHeader('Content-Type', 'application/pdf');
        response.data.pipe(res);
    } catch (error) {
        console.error('File download error:', error.message);
        res.status(500).json({ error: 'Failed to download file.' });
    }
});

// Get stats for dashboard (counts files per role subfolder)
router.get('/stats', requireAdmin, async (req, res) => {
    try {
        const drive = getDriveClient(req.session.tokens);

        // Find main folder
        const folderResponse = await drive.files.list({
            q: "name='Smart Parking Requirements' and mimeType='application/vnd.google-apps.folder' and trashed=false",
            fields: 'files(id)',
            spaces: 'drive'
        });

        const emptyStats = { totalSubmissions: 0, students: 0, faculty: 0, visitors: 0, staff: 0 };

        if (folderResponse.data.files.length === 0) {
            return res.json(emptyStats);
        }

        const mainFolderId = folderResponse.data.files[0].id;

        // Get role subfolders
        const subfolderResponse = await drive.files.list({
            q: `'${mainFolderId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
            fields: 'files(id, name)',
            spaces: 'drive'
        });

        if (subfolderResponse.data.files.length === 0) {
            return res.json(emptyStats);
        }

        const stats = { totalSubmissions: 0, students: 0, faculty: 0, visitors: 0, staff: 0 };

        // Count files in each role subfolder
        for (const subfolder of subfolderResponse.data.files) {
            const countRes = await drive.files.list({
                q: `'${subfolder.id}' in parents and trashed=false and mimeType='application/pdf'`,
                fields: 'files(id)',
                pageSize: 1000
            });
            const count = countRes.data.files.length;
            stats.totalSubmissions += count;

            const roleName = subfolder.name.toLowerCase();
            if (roleName === 'student') stats.students = count;
            else if (roleName === 'faculty') stats.faculty = count;
            else if (roleName === 'visitor') stats.visitors = count;
            else if (roleName.includes('staff') || roleName.includes('university')) stats.staff = count;
        }

        res.json(stats);
    } catch (error) {
        console.error('Stats error:', error.message);
        res.status(500).json({ error: 'Failed to load statistics.' });
    }
});

module.exports = router;
