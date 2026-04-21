const express = require('express');
const { google } = require('googleapis');
const { generatePDF } = require('../utils/pdf');
const { Readable } = require('stream');
const router = express.Router();

// Helper: get authenticated Drive client using admin session tokens
function getDriveClient(tokens) {
    const oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI
    );
    oauth2Client.setCredentials(tokens);
    return google.drive({ version: 'v3', auth: oauth2Client });
}

// Helper: Find or create a folder by name, optionally under a parent
async function findOrCreateFolder(drive, folderName, parentId = null) {
    let query = `name='${folderName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    if (parentId) {
        query += ` and '${parentId}' in parents`;
    }

    const response = await drive.files.list({
        q: query,
        fields: 'files(id, name)',
        spaces: 'drive'
    });

    if (response.data.files.length > 0) {
        return response.data.files[0].id;
    }

    // Create the folder
    const folderMetadata = {
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder'
    };
    if (parentId) {
        folderMetadata.parents = [parentId];
    }

    const folder = await drive.files.create({
        resource: folderMetadata,
        fields: 'id'
    });

    return folder.data.id;
}

// Helper: Get the organized folder for a specific role
// Structure: Smart Parking Requirements / Student|Faculty|Visitor|University Staff
async function getRoleFolder(drive, role) {
    // Main folder
    const mainFolderId = await findOrCreateFolder(drive, 'Smart Parking Requirements');

    // Role subfolder
    const roleFolderName = role || 'Other';
    const roleFolderId = await findOrCreateFolder(drive, roleFolderName, mainFolderId);

    return roleFolderId;
}

// Submit form, generate PDF, upload to Drive
router.post('/submit', async (req, res) => {
    try {
        const { role, name, studentId, department, subject, parkingProblems, suggestedSolutions } = req.body;

        // Validate required fields
        if (!role || !name) {
            return res.status(400).json({ error: 'Role and Name are required fields.' });
        }

        if (role === 'Student' && (!studentId || !department)) {
            return res.status(400).json({ error: 'Student ID and Department are required for students.' });
        }

        if (role === 'Faculty' && !subject) {
            return res.status(400).json({ error: 'Subject is required for faculty.' });
        }

        if (!parkingProblems) {
            return res.status(400).json({ error: 'Parking Problems field is required.' });
        }

        // Build form data object
        const now = new Date();
        const timestamp = now.toISOString().replace(/[:.]/g, '-').substring(0, 19);
        const formattedDate = now.toLocaleString('en-US', {
            year: 'numeric', month: 'long', day: 'numeric',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
        });

        const formData = {
            role,
            name,
            studentId: studentId || '',
            department: department || '',
            subject: subject || '',
            parkingProblems,
            suggestedSolutions: suggestedSolutions || '',
            submissionDate: formattedDate
        };

        // Generate PDF
        const pdfBuffer = await generatePDF(formData);

        // Create filename: Role_Name_Timestamp.pdf
        const safeName = name.replace(/[^a-zA-Z0-9]/g, '_');
        const fileName = `${role}_${safeName}_${timestamp}.pdf`;

        // Try uploading to Google Drive if admin tokens exist in any session
        // For public form, we'll store the admin tokens server-side
        let uploadSuccess = false;
        let driveFileId = null;

        // Check if admin tokens are stored
        const adminTokens = global.adminTokens;
        if (adminTokens) {
            try {
                const drive = getDriveClient(adminTokens);
                const folderId = await getRoleFolder(drive, role);

                // Upload PDF to Drive
                const fileMetadata = {
                    name: fileName,
                    parents: [folderId],
                    description: `Role: ${role} | Name: ${name} | Submitted: ${formattedDate}`
                };

                const media = {
                    mimeType: 'application/pdf',
                    body: Readable.from(pdfBuffer)
                };

                const file = await drive.files.create({
                    resource: fileMetadata,
                    media: media,
                    fields: 'id, webViewLink, webContentLink'
                });

                driveFileId = file.data.id;
                uploadSuccess = true;
            } catch (driveError) {
                console.error('Drive upload error:', driveError.message);
            }
        } else {
            console.warn('No admin tokens available. PDF will not be uploaded to Google Drive.');
            console.warn('An admin must log in first to enable Drive uploads.');
        }

        res.json({
            success: true,
            message: uploadSuccess
                ? 'Your response has been recorded and uploaded successfully!'
                : 'Your response has been recorded! (Drive upload pending - admin login required)',
            fileName,
            driveUploaded: uploadSuccess,
            driveFileId
        });

    } catch (error) {
        console.error('Form submission error:', error);
        res.status(500).json({
            error: 'Failed to process your submission. Please try again.',
            details: error.message
        });
    }
});

module.exports = router;
