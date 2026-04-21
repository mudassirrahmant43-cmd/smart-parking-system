/**
 * Smart Parking - Survey Form Logic
 * Handles role selection, dynamic fields, validation, and submission
 */

(function () {
    'use strict';

    // ── DOM References ──
    const roleChips = document.querySelectorAll('.role-chip');
    const selectedRoleInput = document.getElementById('selectedRole');
    const progressBar = document.getElementById('progressBar');
    const surveyForm = document.getElementById('surveyForm');
    const submitBtn = document.getElementById('submitBtn');
    const submitText = document.getElementById('submitText');
    const submitSpinner = document.getElementById('submitSpinner');
    const loadingOverlay = document.getElementById('loadingOverlay');
    const toastContainer = document.getElementById('toastContainer');

    const sections = {
        'Student': document.getElementById('section-student'),
        'Faculty': document.getElementById('section-faculty'),
        'Visitor': document.getElementById('section-visitor'),
        'University Staff': document.getElementById('section-staff')
    };

    let currentRole = 'Student';

    // ── Role Selection ──
    roleChips.forEach(chip => {
        chip.addEventListener('click', () => {
            const role = chip.dataset.role;
            if (role === currentRole) return;

            currentRole = role;
            selectedRoleInput.value = role;

            // Update chip styles
            roleChips.forEach(c => c.classList.remove('active'));
            chip.classList.add('active');

            // Show/hide sections
            Object.entries(sections).forEach(([key, section]) => {
                if (key === role) {
                    section.classList.add('visible');
                } else {
                    section.classList.remove('visible');
                }
            });

            // Update progress
            updateProgress(50);

            // Clear previous errors
            clearAllErrors();
        });
    });

    // ── Progress Bar ──
    function updateProgress(percent) {
        progressBar.style.width = percent + '%';
        progressBar.style.transition = 'width 0.4s ease';
    }

    // Track input activity for progress
    surveyForm.addEventListener('input', () => {
        const filled = getFilledFieldCount();
        const total = getTotalFieldCount();
        const percent = Math.min(25 + (filled / total) * 75, 100);
        updateProgress(percent);
    });

    function getFilledFieldCount() {
        let count = 0;
        const fields = getActiveFields();
        fields.forEach(f => { if (f.value.trim()) count++; });
        return count;
    }

    function getTotalFieldCount() {
        return getActiveFields().length;
    }

    function getActiveFields() {
        const fields = [];
        const activeSection = sections[currentRole];
        if (activeSection) {
            activeSection.querySelectorAll('input, select, textarea').forEach(f => fields.push(f));
        }
        fields.push(document.getElementById('parking-problems'));
        fields.push(document.getElementById('suggested-solutions'));
        return fields;
    }

    // ── Validation ──
    function validateForm() {
        clearAllErrors();
        let valid = true;

        // Validate role-specific fields
        if (currentRole === 'Student') {
            if (!validateField('student-name')) valid = false;
            if (!validateField('student-id')) valid = false;
            if (!validateSelect('student-department')) valid = false;
        } else if (currentRole === 'Faculty') {
            if (!validateField('faculty-name')) valid = false;
            if (!validateField('faculty-subject')) valid = false;
        } else if (currentRole === 'Visitor') {
            if (!validateField('visitor-name')) valid = false;
        } else if (currentRole === 'University Staff') {
            if (!validateField('staff-name')) valid = false;
        }

        // Validate shared fields
        if (!validateField('parking-problems')) valid = false;

        return valid;
    }

    function validateField(id) {
        const field = document.getElementById(id);
        if (!field || !field.value.trim()) {
            showFieldError(field);
            return false;
        }
        return true;
    }

    function validateSelect(id) {
        const field = document.getElementById(id);
        if (!field || !field.value) {
            showFieldError(field);
            return false;
        }
        return true;
    }

    function showFieldError(field) {
        if (!field) return;
        const group = field.closest('.form-group');
        if (group) group.classList.add('has-error');
        field.addEventListener('input', () => {
            const g = field.closest('.form-group');
            if (g) g.classList.remove('has-error');
        }, { once: true });
    }

    function clearAllErrors() {
        document.querySelectorAll('.form-group.has-error').forEach(g => {
            g.classList.remove('has-error');
        });
    }

    // ── Form Submission ──
    surveyForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!validateForm()) {
            showToast('Please fill in all required fields.', 'error');
            return;
        }

        // Collect data
        const formData = { role: currentRole, parkingProblems: document.getElementById('parking-problems').value.trim(), suggestedSolutions: document.getElementById('suggested-solutions').value.trim() };

        if (currentRole === 'Student') {
            formData.name = document.getElementById('student-name').value.trim();
            formData.studentId = document.getElementById('student-id').value.trim();
            formData.department = document.getElementById('student-department').value;
        } else if (currentRole === 'Faculty') {
            formData.name = document.getElementById('faculty-name').value.trim();
            formData.subject = document.getElementById('faculty-subject').value.trim();
        } else if (currentRole === 'Visitor') {
            formData.name = document.getElementById('visitor-name').value.trim();
        } else if (currentRole === 'University Staff') {
            formData.name = document.getElementById('staff-name').value.trim();
        }

        // Show loading state
        setLoading(true);

        try {
            const response = await fetch('/api/form/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || 'Submission failed');
            }

            // Redirect to success page
            const params = new URLSearchParams({
                file: result.fileName || '',
                drive: result.driveUploaded ? 'true' : 'false'
            });
            window.location.href = '/success?' + params.toString();

        } catch (error) {
            setLoading(false);
            showToast(error.message || 'Something went wrong. Please try again.', 'error');
        }
    });

    function setLoading(loading) {
        if (loading) {
            submitBtn.disabled = true;
            submitText.style.display = 'none';
            submitSpinner.style.display = 'inline-block';
            loadingOverlay.classList.add('active');
        } else {
            submitBtn.disabled = false;
            submitText.style.display = 'inline';
            submitSpinner.style.display = 'none';
            loadingOverlay.classList.remove('active');
        }
    }

    // ── Toast Notifications ──
    function showToast(message, type = 'info') {
        const icons = { success: 'check_circle', error: 'error', info: 'info' };
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `
            <span class="material-symbols-outlined toast-icon" style="color:${type === 'success' ? '#10b981' : type === 'error' ? 'var(--error)' : 'var(--primary)'};">${icons[type]}</span>
            <span class="toast-message">${message}</span>
            <button class="toast-close" onclick="this.parentElement.classList.add('toast-exit');setTimeout(()=>this.parentElement.remove(),300);">
                <span class="material-symbols-outlined" style="font-size:1.125rem;">close</span>
            </button>
        `;
        toastContainer.appendChild(toast);
        setTimeout(() => {
            if (toast.parentElement) {
                toast.classList.add('toast-exit');
                setTimeout(() => toast.remove(), 300);
            }
        }, 5000);
    }

    // Initialize progress
    updateProgress(25);
})();
