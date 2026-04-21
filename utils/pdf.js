const PDFDocument = require('pdfkit');

/**
 * Generate a well-formatted PDF from form submission data
 * @param {Object} data - Form data
 * @returns {Promise<Buffer>} - PDF buffer
 */
function generatePDF(data) {
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({
                size: 'A4',
                margin: 60,
                info: {
                    Title: `Parking Requirements - ${data.role} - ${data.name}`,
                    Author: 'Smart Parking Management System',
                    Subject: 'Requirements Collection',
                    CreationDate: new Date()
                }
            });

            const chunks = [];
            doc.on('data', (chunk) => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            const primaryColor = '#0053dc';
            const darkText = '#2c3437';
            const lightText = '#596064';
            const bgLight = '#f0f4f7';

            // ── Header Banner ──
            doc.rect(0, 0, doc.page.width, 140).fill(primaryColor);

            // Logo area
            doc.fontSize(12)
               .fill('#ffffff')
               .font('Helvetica-Bold')
               .text('🅿️', 60, 35, { continued: true })
               .fontSize(18)
               .text('  Smart Parking Pro', { continued: false });

            doc.fontSize(10)
               .fill('rgba(255,255,255,0.7)')
               .font('Helvetica')
               .text('Requirements Collection Report', 60, 60);

            // Right-aligned date on banner
            const submissionDate = data.submissionDate || new Date().toLocaleString();
            doc.fontSize(9)
               .fill('rgba(255,255,255,0.8)')
               .font('Helvetica')
               .text(submissionDate, 300, 40, { width: 195, align: 'right' });

            // Title on banner
            doc.fontSize(28)
               .fill('#ffffff')
               .font('Helvetica-Bold')
               .text('Submission Report', 60, 90);

            // ── Role Badge ──
            const roleColors = {
                'Student': '#0053dc',
                'Faculty': '#695781',
                'Visitor': '#3e76fe',
                'University Staff': '#575f72'
            };
            const roleColor = roleColors[data.role] || primaryColor;

            doc.moveDown(3);
            const badgeY = 170;

            doc.roundedRect(60, badgeY, 130, 32, 16).fill(roleColor);
            doc.fontSize(11)
               .fill('#ffffff')
               .font('Helvetica-Bold')
               .text(data.role.toUpperCase(), 60, badgeY + 9, { width: 130, align: 'center' });

            // ── Personal Information Section ──
            let currentY = badgeY + 60;

            // Section divider
            doc.rect(60, currentY, 4, 24).fill(primaryColor);
            doc.fontSize(16)
               .fill(darkText)
               .font('Helvetica-Bold')
               .text('Personal Information', 74, currentY + 3);

            currentY += 45;

            // Info rows
            const drawField = (label, value, y) => {
                doc.roundedRect(60, y, 475, 50, 8).fill(bgLight);
                doc.fontSize(9)
                   .fill(lightText)
                   .font('Helvetica')
                   .text(label, 75, y + 8);
                doc.fontSize(13)
                   .fill(darkText)
                   .font('Helvetica-Bold')
                   .text(value || 'N/A', 75, y + 24);
                return y + 60;
            };

            currentY = drawField('Full Name', data.name, currentY);

            if (data.role === 'Student') {
                currentY = drawField('Student ID', data.studentId, currentY);
                currentY = drawField('Department', data.department, currentY);
            } else if (data.role === 'Faculty') {
                currentY = drawField('Subject', data.subject, currentY);
            }

            // ── Parking Experience Section ──
            currentY += 15;
            doc.rect(60, currentY, 4, 24).fill(primaryColor);
            doc.fontSize(16)
               .fill(darkText)
               .font('Helvetica-Bold')
               .text('Parking Experience', 74, currentY + 3);

            currentY += 45;

            // Parking Problems
            doc.fontSize(9)
               .fill(lightText)
               .font('Helvetica')
               .text('PARKING PROBLEMS', 60, currentY);
            currentY += 18;

            doc.roundedRect(60, currentY, 475, 0).fill(bgLight); // placeholder rect
            const problemsHeight = doc.heightOfString(data.parkingProblems || 'No problems reported.', { width: 445 });
            doc.roundedRect(60, currentY, 475, Math.max(problemsHeight + 20, 50), 8).fill(bgLight);
            doc.fontSize(11)
               .fill(darkText)
               .font('Helvetica')
               .text(data.parkingProblems || 'No problems reported.', 75, currentY + 10, { width: 445 });

            currentY += Math.max(problemsHeight + 20, 50) + 15;

            // Check if we need a new page
            if (currentY > 650) {
                doc.addPage();
                currentY = 60;
            }

            // Suggested Solutions
            doc.fontSize(9)
               .fill(lightText)
               .font('Helvetica')
               .text('SUGGESTED SOLUTIONS', 60, currentY);
            currentY += 18;

            const solutionsHeight = doc.heightOfString(data.suggestedSolutions || 'No solutions suggested.', { width: 445 });
            doc.roundedRect(60, currentY, 475, Math.max(solutionsHeight + 20, 50), 8).fill(bgLight);
            doc.fontSize(11)
               .fill(darkText)
               .font('Helvetica')
               .text(data.suggestedSolutions || 'No solutions suggested.', 75, currentY + 10, { width: 445 });

            currentY += Math.max(solutionsHeight + 20, 50) + 30;

            // Check if we need a new page for footer
            if (currentY > 700) {
                doc.addPage();
                currentY = 60;
            }

            // ── Footer ──
            const footerY = Math.max(currentY, 720);
            doc.rect(0, footerY, doc.page.width, 80).fill(bgLight);
            doc.fontSize(8)
               .fill(lightText)
               .font('Helvetica')
               .text('Generated by Smart Parking Management System', 60, footerY + 15);
            doc.text('Software Requirements Engineering Project © 2024', 60, footerY + 30);
            doc.text(`Document ID: ${generateRefId()}`, 60, footerY + 45);

            doc.end();
        } catch (error) {
            reject(error);
        }
    });
}

function generateRefId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let id = 'PS-';
    for (let i = 0; i < 4; i++) id += chars[Math.floor(Math.random() * chars.length)];
    id += '-';
    for (let i = 0; i < 1; i++) id += chars[Math.floor(Math.random() * chars.length)];
    return id;
}

module.exports = { generatePDF };
