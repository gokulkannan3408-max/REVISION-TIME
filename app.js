// Task Management Application
let tasks = [];
let currentDate = new Date();
let editingTaskId = null;
let notificationIntervals = new Map(); // Store intervals for each task
let notificationChart = null; // Chart.js instance
let notificationStats = {
    sent: 0,
    scheduled: 0,
    completed: 0,
    successRewards: 0 // Track success rewards (completed tasks)
}; // Track notification statistics

// DOM Elements
const taskList = document.getElementById('taskList');
const addTaskBtn = document.getElementById('addTaskBtn');
const taskModal = document.getElementById('taskModal');
const closeModal = document.getElementById('closeModal');
const cancelBtn = document.getElementById('cancelBtn');
const taskForm = document.getElementById('taskForm');
const taskIdInput = document.getElementById('taskId');
const taskTitleInput = document.getElementById('taskTitle');
const taskDescriptionInput = document.getElementById('taskDescription');
const taskDateInput = document.getElementById('taskDate');
const modalTitle = document.getElementById('modalTitle');
const calendarGrid = document.getElementById('calendarGrid');
const currentMonthYear = document.getElementById('currentMonthYear');
const prevMonthBtn = document.getElementById('prevMonth');
const nextMonthBtn = document.getElementById('nextMonth');
const successOverlay = document.getElementById('successOverlay');
const totalTasksEl = document.getElementById('totalTasks');
const completedTasksEl = document.getElementById('completedTasks');
const pendingTasksEl = document.getElementById('pendingTasks');
const chartContainer = document.getElementById('chartContainer');
const chartOverlay = document.getElementById('chartOverlay');
const notificationSettingsModal = document.getElementById('notificationSettingsModal');
const closeSettingsModal = document.getElementById('closeSettingsModal');
const cancelSettingsBtn = document.getElementById('cancelSettingsBtn');
const requestPermissionBtn = document.getElementById('requestPermissionBtn');
const notificationStatus = document.getElementById('notificationStatus');
const statusText = document.getElementById('statusText');
const enableNotificationsBtn = document.getElementById('enableNotifications');
const openSettingsBtn = document.getElementById('openSettingsBtn');
const mobileInstructions = document.getElementById('mobileInstructions');
const mobileInstructionText = document.getElementById('mobileInstructionText');
const settingsSteps = document.getElementById('settingsSteps');
const summaryNotifications = document.getElementById('summaryNotifications');
const summaryCompleted = document.getElementById('summaryCompleted');
const summaryRewards = document.getElementById('summaryRewards');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadFromLocalStorage();
    loadNotificationStats();
    updateNotificationUI();
    displayTasks();
    renderCalendar();
    setupEventListeners();
    initializeNotificationScheduler();
    // Initialize chart - ensure it's always visible
    initializeChart();
    updateStatistics();
    updateChartSummary();
    requestNotificationPermission();
    
    // Force chart to be visible
    const chartContainerEl = document.getElementById('chartContainer');
    if (chartContainerEl) {
        chartContainerEl.style.display = 'block';
        chartContainerEl.style.visibility = 'visible';
    }
    
    // Close success overlay on click
    if (successOverlay) {
        successOverlay.addEventListener('click', (e) => {
            if (e.target === successOverlay) {
                hideSuccessAnimation();
            }
        });
    }
});

// ==================== LocalStorage Functions (Mobile Storage) ====================

function saveToLocalStorage() {
    try {
        // Save tasks
        localStorage.setItem('revisionTasks', JSON.stringify(tasks));
        
        // Save notification statistics
        localStorage.setItem('notificationStats', JSON.stringify(notificationStats));
        
        // Mobile-specific: Try to use IndexedDB if available for better storage
        if ('indexedDB' in window) {
            saveToIndexedDB();
        }
    } catch (error) {
        console.error('Error saving to storage:', error);
        // Fallback: Try to clear some space and retry
        try {
            const oldTasks = tasks.filter(t => {
                const taskDate = t.date ? new Date(t.date) : null;
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                // Keep only tasks from last 90 days
                return !taskDate || (taskDate >= new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000));
            });
            localStorage.setItem('revisionTasks', JSON.stringify(oldTasks));
        } catch (retryError) {
            console.error('Retry save failed:', retryError);
        }
    }
}

function loadFromLocalStorage() {
    try {
        const storedTasks = localStorage.getItem('revisionTasks');
        if (storedTasks) {
            tasks = JSON.parse(storedTasks);
            // Convert date strings back to Date objects for proper handling
            tasks = tasks.map(task => ({
                ...task,
                date: task.date || null
            }));
        }
        
        // Load notification statistics
        const storedStats = localStorage.getItem('notificationStats');
        if (storedStats) {
            notificationStats = JSON.parse(storedStats);
        }
    } catch (error) {
        console.error('Error loading from storage:', error);
        tasks = [];
        notificationStats = { sent: 0, scheduled: 0, completed: 0 };
    }
}

function loadNotificationStats() {
    try {
        const storedStats = localStorage.getItem('notificationStats');
        if (storedStats) {
            notificationStats = JSON.parse(storedStats);
        }
    } catch (error) {
        console.error('Error loading notification stats:', error);
    }
}

// IndexedDB for better mobile storage (optional enhancement)
function saveToIndexedDB() {
    // This is a placeholder for future IndexedDB implementation
    // For now, localStorage works well on mobile browsers
}

// ==================== CRUD Operations ====================

function addTask(title, description, date) {
    const newTask = {
        id: Date.now().toString(),
        title: title.trim(),
        description: description.trim(),
        date: date || null,
        completed: false,
        createdAt: new Date().toISOString()
    };
    
    tasks.push(newTask);
    saveToLocalStorage();
    displayTasks();
    renderCalendar();
    updateStatistics();
    updateChart();
    
    // Show notification if date is selected and schedule recurring notifications
    if (date) {
        notificationStats.scheduled++;
        showNotification(newTask.title, date);
        // Only schedule if date is recent/near
        if (isRecentOrNearDate(date)) {
            // Reinitialize scheduler to ensure only the nearest task gets notifications
            initializeNotificationScheduler();
        }
        saveToLocalStorage();
    }
    
    return newTask;
}

function editTask(id, title, description, date) {
    const task = tasks.find(t => t.id === id);
    if (task) {
        const oldDate = task.date;
        task.title = title.trim();
        task.description = description.trim();
        
        // Clear old notification interval if date changed
        if (oldDate && oldDate !== date) {
            clearTaskNotifications(id);
        }
        
        task.date = date || null;
        
        saveToLocalStorage();
        displayTasks();
        renderCalendar();
        updateStatistics();
        updateChart();
        
        // Show notification and schedule recurring if date is newly selected or changed
        if (date && date !== oldDate) {
            notificationStats.scheduled++;
            showNotification(task.title, date);
            // Only schedule if date is recent/near and task is not completed
            if (!task.completed && isRecentOrNearDate(date)) {
                // Clear any existing notifications first
                initializeNotificationScheduler();
            }
            saveToLocalStorage();
        }
    }
}

function deleteTask(id) {
    // Clear notifications for this task
    clearTaskNotifications(id);
    
    tasks = tasks.filter(t => t.id !== id);
    saveToLocalStorage();
    displayTasks();
    renderCalendar();
    updateStatistics();
    updateChart();
}

function toggleComplete(id) {
    const task = tasks.find(t => t.id === id);
    if (task) {
        const wasCompleted = task.completed;
        task.completed = !task.completed;
        saveToLocalStorage();
        displayTasks();
        updateStatistics();
        
        // If task is now completed, stop notifications and move to next task
        if (task.completed && !wasCompleted) {
            clearTaskNotifications(id);
            notificationStats.completed++;
            notificationStats.successRewards++; // Increment success rewards
            saveToLocalStorage();
            updateChart();
            showSuccessAnimation();
            // Schedule next task notifications
            scheduleNextTaskNotifications();
        } else if (!task.completed && wasCompleted && task.date) {
            // If task is uncompleted, decrease counts
            if (notificationStats.completed > 0) notificationStats.completed--;
            if (notificationStats.successRewards > 0) notificationStats.successRewards--;
            saveToLocalStorage();
            updateChart();
            // Restart notifications if date is recent/near
            if (isRecentOrNearDate(task.date)) {
                scheduleRecurringNotifications(task.id, task.title, task.date);
            }
        }
    }
}

function displayTasks() {
    if (tasks.length === 0) {
        taskList.innerHTML = `
            <div class="empty-state">
                <p>No tasks yet. Click the + button to add your first task!</p>
            </div>
        `;
        return;
    }
    
    // Sort tasks: incomplete first, then by date, then by creation time
    const sortedTasks = [...tasks].sort((a, b) => {
        if (a.completed !== b.completed) {
            return a.completed ? 1 : -1;
        }
        if (a.date && b.date) {
            return new Date(a.date) - new Date(b.date);
        }
        if (a.date) return -1;
        if (b.date) return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
    });
    
    taskList.innerHTML = sortedTasks.map(task => createTaskCard(task)).join('');
    
    // Attach event listeners to task cards
    sortedTasks.forEach(task => {
        attachTaskEventListeners(task.id);
    });
}

function createTaskCard(task) {
    const dateDisplay = task.date 
        ? new Date(task.date).toLocaleDateString('en-US', { 
            year: 'numeric', 
            month: 'short', 
            day: 'numeric' 
        })
        : 'No date selected';
    
    return `
        <div class="task-card ${task.completed ? 'completed' : ''}" data-task-id="${task.id}">
            <div class="task-header">
                <h3 class="task-title" data-action="edit">${escapeHtml(task.title)}</h3>
                <div class="task-actions">
                    <input 
                        type="checkbox" 
                        class="task-checkbox" 
                        ${task.completed ? 'checked' : ''}
                        data-action="toggle"
                    >
                    <button class="btn-edit" data-action="edit">Edit</button>
                    <button class="btn-delete" data-action="delete">Delete</button>
                </div>
            </div>
            ${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ''}
            <div class="task-footer">
                <div>
                    <span class="task-date-label">Due Date: </span>
                    <span class="task-date">${dateDisplay}</span>
                </div>
            </div>
        </div>
    `;
}

function attachTaskEventListeners(taskId) {
    const taskCard = document.querySelector(`[data-task-id="${taskId}"]`);
    if (!taskCard) return;
    
    // Edit button and title click
    taskCard.querySelectorAll('[data-action="edit"]').forEach(element => {
        element.addEventListener('click', () => openEditModal(taskId));
    });
    
    // Delete button
    taskCard.querySelector('[data-action="delete"]').addEventListener('click', () => {
        if (confirm('Are you sure you want to delete this task?')) {
            deleteTask(taskId);
        }
    });
    
    // Toggle complete checkbox
    taskCard.querySelector('[data-action="toggle"]').addEventListener('change', () => {
        toggleComplete(taskId);
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ==================== Modal Functions ====================

function openAddModal() {
    editingTaskId = null;
    modalTitle.textContent = 'Add New Task';
    taskForm.reset();
    taskIdInput.value = '';
    taskDateInput.value = '';
    taskModal.classList.add('show');
}

function openEditModal(taskId) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    
    editingTaskId = taskId;
    modalTitle.textContent = 'Edit Task';
    taskIdInput.value = task.id;
    taskTitleInput.value = task.title;
    taskDescriptionInput.value = task.description || '';
    taskDateInput.value = task.date || '';
    taskModal.classList.add('show');
}

function closeModalFunc() {
    taskModal.classList.remove('show');
    editingTaskId = null;
    taskForm.reset();
}

// ==================== Calendar Functions ====================

function renderCalendar() {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    
    // Update month/year display
    currentMonthYear.textContent = new Date(year, month).toLocaleDateString('en-US', { 
        month: 'long', 
        year: 'numeric' 
    });
    
    // Get first day of month and number of days
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();
    
    // Get dates that have tasks
    const datesWithTasks = new Set(
        tasks
            .filter(task => task.date)
            .map(task => {
                const date = new Date(task.date);
                return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            })
    );
    
    // Clear calendar
    calendarGrid.innerHTML = '';
    
    // Add day headers
    const dayHeaders = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    dayHeaders.forEach(day => {
        const header = document.createElement('div');
        header.className = 'calendar-day-header';
        header.textContent = day;
        calendarGrid.appendChild(header);
    });
    
    // Add empty cells for days before month starts
    for (let i = 0; i < startingDayOfWeek; i++) {
        const emptyDay = document.createElement('div');
        emptyDay.className = 'calendar-day other-month';
        calendarGrid.appendChild(emptyDay);
    }
    
    // Add days of current month
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const isToday = date.getTime() === today.getTime();
        const hasTask = datesWithTasks.has(dateStr);
        
        const dayElement = document.createElement('div');
        dayElement.className = 'calendar-day';
        dayElement.textContent = day;
        
        if (isToday) {
            dayElement.classList.add('today');
        }
        if (hasTask) {
            dayElement.classList.add('has-task');
        }
        if (month !== currentDate.getMonth()) {
            dayElement.classList.add('other-month');
        }
        
        // Make day clickable to select date for task
        dayElement.addEventListener('click', () => {
            if (editingTaskId) {
                // If editing a task, update its date
                const task = tasks.find(t => t.id === editingTaskId);
                if (task) {
                    taskDateInput.value = dateStr;
                }
            } else {
                // If not editing, open add modal with date pre-selected
                openAddModal();
                taskDateInput.value = dateStr;
            }
        });
        
        calendarGrid.appendChild(dayElement);
    }
    
    // Add empty cells for days after month ends
    const totalCells = calendarGrid.children.length;
    const remainingCells = 42 - totalCells; // 6 rows * 7 days
    for (let i = 0; i < remainingCells; i++) {
        const emptyDay = document.createElement('div');
        emptyDay.className = 'calendar-day other-month';
        calendarGrid.appendChild(emptyDay);
    }
}

function navigateMonth(direction) {
    currentDate.setMonth(currentDate.getMonth() + direction);
    renderCalendar();
}

// ==================== Notification Functions ====================

function checkNotificationPermission() {
    if (!('Notification' in window)) {
        updateNotificationUI('not-supported');
        return;
    }
    
    const permission = Notification.permission;
    updateNotificationUI(permission);
    
    if (permission === 'granted') {
        // Initialize notifications for existing tasks
        initializeNotificationScheduler();
    }
}

function requestNotificationPermission() {
    if (!('Notification' in window)) {
        if (statusText) {
            statusText.textContent = '⚠ Your browser does not support notifications. Please use a modern browser.';
            if (notificationStatus) {
                notificationStatus.className = 'notification-status denied';
            }
        }
        return;
    }
    
    if (Notification.permission === 'granted') {
        if (statusText) {
            statusText.textContent = '✓ Notifications are already enabled!';
            if (notificationStatus) {
                notificationStatus.className = 'notification-status granted';
            }
        }
        closeNotificationSettingsModal();
        return;
    }
    
    // Request permission immediately - this opens the browser prompt
    Notification.requestPermission().then(permission => {
        checkNotificationPermission();
        
        if (permission === 'granted') {
            // Show success message
            if (statusText) {
                statusText.textContent = '✓ Notifications enabled successfully! You will now receive task reminders.';
                if (notificationStatus) {
                    notificationStatus.className = 'notification-status granted';
                }
            }
            
            // Hide mobile instructions
            if (mobileInstructions) {
                mobileInstructions.style.display = 'none';
            }
            if (openSettingsBtn) {
                openSettingsBtn.style.display = 'none';
            }
            
            // Initialize notifications for existing tasks
            initializeNotificationScheduler();
            
            // Show a test notification
            setTimeout(() => {
                showNotification('Welcome!', new Date().toISOString().split('T')[0], false);
            }, 500);
            
            // Close modal after 2 seconds
            setTimeout(() => {
                closeNotificationSettingsModal();
            }, 2000);
        } else if (permission === 'denied') {
            // Show mobile instructions if on mobile device
            showMobileSettingsInstructions();
        }
    }).catch(error => {
        console.error('Error requesting notification permission:', error);
        showMobileSettingsInstructions();
    });
}

function showMobileSettingsInstructions() {
    // Check if mobile device
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    
    if (isMobile && mobileInstructions) {
        mobileInstructions.style.display = 'block';
    }
    
    if (openSettingsBtn) {
        openSettingsBtn.style.display = 'inline-block';
    }
    
    // Update status
    if (statusText) {
        statusText.textContent = '✗ Notifications were blocked. Please enable them in your phone settings.';
        if (notificationStatus) {
            notificationStatus.className = 'notification-status denied';
        }
    }
    
    // Detect browser and show specific instructions
    detectBrowserAndShowInstructions();
}

function detectBrowserAndShowInstructions() {
    const userAgent = navigator.userAgent;
    let browserName = 'Browser';
    let steps = [];
    
    if (/Chrome/i.test(userAgent) && !/Edg|OPR/i.test(userAgent)) {
        browserName = 'Chrome';
        steps = [
            'Open your phone\'s <strong>Settings</strong>',
            'Go to <strong>Apps</strong> or <strong>Applications</strong>',
            'Find and tap <strong>Chrome</strong>',
            'Tap <strong>Notifications</strong>',
            'Enable <strong>Show notifications</strong>',
            'Return to this website'
        ];
    } else if (/Safari/i.test(userAgent) && /iPhone|iPad|iPod/i.test(userAgent)) {
        browserName = 'Safari';
        steps = [
            'Open your phone\'s <strong>Settings</strong>',
            'Scroll down and tap <strong>Safari</strong>',
            'Tap <strong>Notifications</strong>',
            'Enable notifications',
            'Return to this website'
        ];
    } else if (/Firefox/i.test(userAgent)) {
        browserName = 'Firefox';
        steps = [
            'Open your phone\'s <strong>Settings</strong>',
            'Go to <strong>Apps</strong>',
            'Find and tap <strong>Firefox</strong>',
            'Tap <strong>Notifications</strong>',
            'Enable notifications',
            'Return to this website'
        ];
    } else {
        steps = [
            'Open your phone\'s <strong>Settings</strong>',
            'Go to <strong>Apps</strong> or <strong>Applications</strong>',
            'Find your <strong>Browser</strong>',
            'Tap <strong>Notifications</strong>',
            'Enable notifications',
            'Return to this website'
        ];
    }
    
    if (mobileInstructionText) {
        mobileInstructionText.innerHTML = `To enable notifications for <strong>${browserName}</strong>, follow these steps:`;
    }
    
    if (settingsSteps) {
        settingsSteps.innerHTML = steps.map(step => `<li>${step}</li>`).join('');
    }
}

function openSettingsGuide() {
    // Show detailed instructions
    if (mobileInstructions) {
        mobileInstructions.style.display = 'block';
    }
    
    // Scroll to instructions
    mobileInstructions?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    
    // Update button text
    if (openSettingsBtn) {
        openSettingsBtn.textContent = '✓ Instructions Shown Below';
        setTimeout(() => {
            if (openSettingsBtn) {
                openSettingsBtn.innerHTML = '<span class="btn-icon">⚙️</span> Open Settings Guide';
            }
        }, 2000);
    }
}

function showNotificationSettingsModal() {
    if (notificationSettingsModal) {
        notificationSettingsModal.classList.add('show');
        checkNotificationPermission();
        
        // Hide mobile instructions initially (will show if permission denied)
        if (mobileInstructions) {
            mobileInstructions.style.display = 'none';
        }
        if (openSettingsBtn) {
            openSettingsBtn.style.display = 'none';
        }
        
        // Update button text
        if (requestPermissionBtn) {
            requestPermissionBtn.innerHTML = '<span class="btn-icon">🔔</span> Enable Notifications';
        }
    }
}

function closeNotificationSettingsModal() {
    if (notificationSettingsModal) {
        notificationSettingsModal.classList.remove('show');
    }
}

function setupNotificationSettings() {
    // Make chart container clickable
    if (chartContainer) {
        chartContainer.addEventListener('click', () => {
            if (Notification.permission !== 'granted') {
                showNotificationSettingsModal();
            }
        });
    }
    
    // Close settings modal buttons
    if (closeSettingsModal) {
        closeSettingsModal.addEventListener('click', closeNotificationSettingsModal);
    }
    
    if (cancelSettingsBtn) {
        cancelSettingsBtn.addEventListener('click', closeNotificationSettingsModal);
    }
    
    // Request permission button
    if (requestPermissionBtn) {
        requestPermissionBtn.addEventListener('click', () => {
            requestNotificationPermission();
        });
    }
    
    // Open settings guide button
    if (openSettingsBtn) {
        openSettingsBtn.addEventListener('click', () => {
            openSettingsGuide();
        });
    }
    
    // Close modal when clicking outside
    if (notificationSettingsModal) {
        notificationSettingsModal.addEventListener('click', (e) => {
            if (e.target === notificationSettingsModal) {
                closeNotificationSettingsModal();
            }
        });
    }
}

function showNotification(taskTitle, date, isRecurring = false) {
    if ('Notification' in window && Notification.permission === 'granted') {
        const dateObj = new Date(date);
        const dateStr = dateObj.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        
        const notificationTitle = isRecurring ? 'Revision Reminder' : 'Task Date Selected';
        const notificationBody = isRecurring 
            ? `Don't forget: "${taskTitle}" is scheduled for ${dateStr}`
            : `Task "${taskTitle}" is scheduled for ${dateStr}`;
        
        const notification = new Notification(notificationTitle, {
            body: notificationBody,
            icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%23667eea"><path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z"/></svg>',
            tag: `task-${Date.now()}`,
            requireInteraction: false
        });
        
        // Track notification sent
        if (isRecurring) {
            notificationStats.sent++;
            saveToLocalStorage();
            updateChart();
        }
        
        notification.onclick = () => {
            window.focus();
            notification.close();
        };
        
        // Auto-close after 5 seconds
        setTimeout(() => {
            notification.close();
        }, 5000);
    } else if (Notification.permission === 'default') {
        // Request permission if not yet requested
        requestNotificationPermission();
    }
}

function checkNotificationPermission() {
    if (!('Notification' in window)) {
        updateNotificationUI('not-supported');
        return;
    }
    
    const permission = Notification.permission;
    updateNotificationUI(permission);
    
    if (permission === 'granted') {
        // Initialize notifications for existing tasks
        initializeNotificationScheduler();
    }
}

function updateNotificationUI(permission) {
    if (!permission && 'Notification' in window) {
        permission = Notification.permission;
    }
    
    // Update chart overlay visibility - chart should always be visible
    if (chartContainer && chartOverlay) {
        if (permission === 'granted') {
            chartContainer.classList.add('has-permission');
            // Hide overlay when permission granted
            if (chartOverlay) chartOverlay.style.display = 'none';
        } else {
            chartContainer.classList.remove('has-permission');
            // Show overlay when permission not granted, but chart is still visible underneath
            if (chartOverlay) chartOverlay.style.display = 'flex';
        }
    }
    
    // Always ensure chart canvas is visible
    const chartCanvas = document.getElementById('notificationChart');
    if (chartCanvas) {
        chartCanvas.style.display = 'block';
        chartCanvas.style.visibility = 'visible';
        chartCanvas.style.opacity = '1';
    }
    
    // Update status in modal if it exists
    if (statusText && notificationStatus) {
        if (permission === 'granted') {
            statusText.textContent = '✓ Notifications enabled! You will receive task reminders.';
            notificationStatus.className = 'notification-status granted';
            // Hide mobile instructions
            if (mobileInstructions) {
                mobileInstructions.style.display = 'none';
            }
            if (openSettingsBtn) {
                openSettingsBtn.style.display = 'none';
            }
        } else if (permission === 'denied') {
            statusText.textContent = '✗ Notifications are blocked. Click "Open Settings Guide" below for instructions.';
            notificationStatus.className = 'notification-status denied';
            // Show mobile instructions and button
            showMobileSettingsInstructions();
        } else if (permission === 'not-supported') {
            statusText.textContent = '⚠ Your browser does not support notifications.';
            notificationStatus.className = 'notification-status denied';
        } else {
            statusText.textContent = 'Click "Enable Notifications" button below to allow notifications.';
            notificationStatus.className = 'notification-status default';
            // Hide mobile instructions initially
            if (mobileInstructions) {
                mobileInstructions.style.display = 'none';
            }
            if (openSettingsBtn) {
                openSettingsBtn.style.display = 'none';
            }
        }
    }
    
    // Update enable button in header if it exists
    if (enableNotificationsBtn) {
        if (permission === 'granted') {
            enableNotificationsBtn.textContent = 'Notifications Enabled';
            enableNotificationsBtn.disabled = true;
            enableNotificationsBtn.style.opacity = '0.6';
        } else if (permission === 'denied') {
            enableNotificationsBtn.textContent = 'Enable in Settings';
            enableNotificationsBtn.disabled = false;
            enableNotificationsBtn.style.opacity = '1';
        } else {
            enableNotificationsBtn.textContent = 'Enable Notifications';
            enableNotificationsBtn.disabled = false;
            enableNotificationsBtn.style.opacity = '1';
        }
    }
}

// Check if a date is recent or near (within 7 days - past or future)
function isRecentOrNearDate(date) {
    const taskDate = new Date(date);
    taskDate.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Calculate difference in days
    const diffTime = taskDate.getTime() - today.getTime();
    const diffDays = Math.abs(Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    
    // Consider dates within 7 days (past or future) as recent/near
    return diffDays <= 7;
}

// Schedule recurring notifications every 5 hours on the task date
function scheduleRecurringNotifications(taskId, taskTitle, date) {
    // Clear any existing interval for this task
    clearTaskNotifications(taskId);
    
    const taskDate = new Date(date);
    taskDate.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Only schedule if the date is recent or near (within 7 days)
    if (!isRecentOrNearDate(date)) {
        return;
    }
    
    // Function to check and notify
    const checkAndNotify = () => {
        const task = tasks.find(t => t.id === taskId);
        if (!task || task.completed || task.date !== date) {
            clearTaskNotifications(taskId);
            // If task completed, move to next task
            if (task && task.completed) {
                scheduleNextTaskNotifications();
            }
            return;
        }
        
        const taskDateObj = new Date(task.date);
        taskDateObj.setHours(0, 0, 0, 0);
        const todayCheck = new Date();
        todayCheck.setHours(0, 0, 0, 0);
        
        // Notify if it's the task date (works for past dates like yesterday too)
        if (taskDateObj.getTime() === todayCheck.getTime()) {
            showNotification(task.title, task.date, true);
        } else {
            // Check if date is still recent, if not clear interval
            if (!isRecentOrNearDate(task.date)) {
                clearTaskNotifications(taskId);
            }
        }
    };
    
    // Check if we're on the task date
    const isTaskDate = taskDate.getTime() === today.getTime();
    
    if (isTaskDate) {
        // If it's the task date, notify immediately and then every 5 hours
        checkAndNotify();
        
        // Set interval to check every 5 hours (5 * 60 * 60 * 1000 milliseconds)
        const intervalId = setInterval(checkAndNotify, 5 * 60 * 60 * 1000);
        notificationIntervals.set(taskId, intervalId);
    } else {
        // Schedule for the task date - check every hour until we reach the date
        const checkInterval = setInterval(() => {
            const task = tasks.find(t => t.id === taskId);
            if (!task || task.completed || task.date !== date) {
                clearInterval(checkInterval);
                notificationIntervals.delete(taskId);
                if (task && task.completed) {
                    scheduleNextTaskNotifications();
                }
                return;
            }
            
            const taskDateObj = new Date(task.date);
            taskDateObj.setHours(0, 0, 0, 0);
            const todayCheck = new Date();
            todayCheck.setHours(0, 0, 0, 0);
            
            if (taskDateObj.getTime() === todayCheck.getTime()) {
                // It's the task date, start 5-hour interval
                clearInterval(checkInterval);
                notificationIntervals.delete(taskId);
                scheduleRecurringNotifications(taskId, taskTitle, date);
            } else if (!isRecentOrNearDate(task.date)) {
                // Date is no longer recent, clear interval
                clearInterval(checkInterval);
                notificationIntervals.delete(taskId);
            }
        }, 60 * 60 * 1000); // Check every hour
        
        notificationIntervals.set(taskId, checkInterval);
    }
}

// Schedule notifications for the next task after completion
function scheduleNextTaskNotifications() {
    // Find the next incomplete task with a recent/near date
    const incompleteTasks = tasks
        .filter(task => !task.completed && task.date && isRecentOrNearDate(task.date))
        .sort((a, b) => {
            const dateA = new Date(a.date);
            const dateB = new Date(b.date);
            return dateA - dateB;
        });
    
    if (incompleteTasks.length > 0) {
        const nextTask = incompleteTasks[0];
        // Schedule notifications for the next task
        scheduleRecurringNotifications(nextTask.id, nextTask.title, nextTask.date);
        
        // Show notification about next task
        const taskDate = new Date(nextTask.date);
        const dateStr = taskDate.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        
        if ('Notification' in window && Notification.permission === 'granted') {
            setTimeout(() => {
                const notification = new Notification('Next Task', {
                    body: `Task completed! Next task: "${nextTask.title}" on ${dateStr}`,
                    icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%2328a745"><path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z"/></svg>',
                    tag: `next-task-${Date.now()}`,
                    requireInteraction: false
                });
                
                notification.onclick = () => {
                    window.focus();
                    notification.close();
                };
                
                setTimeout(() => {
                    notification.close();
                }, 5000);
            }, 1000);
        }
    }
}

// Clear notifications for a specific task
function clearTaskNotifications(taskId) {
    const intervalId = notificationIntervals.get(taskId);
    if (intervalId) {
        clearInterval(intervalId);
        notificationIntervals.delete(taskId);
    }
}

// Initialize notification scheduler for all tasks with recent/near dates
function initializeNotificationScheduler() {
    // Clear all existing intervals
    notificationIntervals.forEach((intervalId) => clearInterval(intervalId));
    notificationIntervals.clear();
    
    // Get incomplete tasks with recent/near dates, sorted by date
    const activeTasks = tasks
        .filter(task => !task.completed && task.date && isRecentOrNearDate(task.date))
        .sort((a, b) => {
            const dateA = new Date(a.date);
            const dateB = new Date(b.date);
            return dateA - dateB;
        });
    
    // Only schedule the first (most recent/near) task to avoid too many notifications
    if (activeTasks.length > 0) {
        const firstTask = activeTasks[0];
        scheduleRecurringNotifications(firstTask.id, firstTask.title, firstTask.date);
    }
}


// ==================== Event Listeners Setup ====================

function setupEventListeners() {
    // Add task button
    addTaskBtn.addEventListener('click', openAddModal);
    
    // Notification enable button
    if (enableNotificationsBtn) {
        enableNotificationsBtn.addEventListener('click', () => {
            requestNotificationPermission();
        });
    }
    
    // Modal close buttons
    closeModal.addEventListener('click', closeModalFunc);
    cancelBtn.addEventListener('click', closeModalFunc);
    
    // Close modal when clicking outside
    taskModal.addEventListener('click', (e) => {
        if (e.target === taskModal) {
            closeModalFunc();
        }
    });
    
    // Form submission
    taskForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const title = taskTitleInput.value.trim();
        const description = taskDescriptionInput.value.trim();
        const date = taskDateInput.value || null;
        
        if (!title) {
            alert('Please enter a task title');
            return;
        }
        
        if (editingTaskId) {
            editTask(editingTaskId, title, description, date);
        } else {
            addTask(title, description, date);
        }
        
        closeModalFunc();
    });
    
    // Calendar navigation
    prevMonthBtn.addEventListener('click', () => navigateMonth(-1));
    nextMonthBtn.addEventListener('click', () => navigateMonth(1));
}

// ==================== Success Animation ====================

function showSuccessAnimation() {
    if (successOverlay) {
        successOverlay.classList.add('show');
        // Auto-hide after 2.5 seconds
        setTimeout(() => {
            hideSuccessAnimation();
        }, 2500);
    }
}

function hideSuccessAnimation() {
    if (successOverlay) {
        successOverlay.classList.remove('show');
    }
}

// ==================== Statistics and Chart ====================

function updateStatistics() {
    const total = tasks.length;
    const completed = tasks.filter(t => t.completed).length;
    const pending = total - completed;
    
    if (totalTasksEl) totalTasksEl.textContent = total;
    if (completedTasksEl) completedTasksEl.textContent = completed;
    if (pendingTasksEl) pendingTasksEl.textContent = pending;
}

function initializeChart() {
    const ctx = document.getElementById('notificationChart');
    if (!ctx) {
        console.error('Chart canvas not found');
        return;
    }
    
    // Make sure chart container and canvas are visible
    const chartContainer = document.getElementById('chartContainer');
    const chartWrapper = document.querySelector('.pie-chart-wrapper');
    if (chartContainer) {
        chartContainer.style.display = 'block';
        chartContainer.style.visibility = 'visible';
    }
    if (chartWrapper) {
        chartWrapper.style.display = 'flex';
    }
    if (ctx) {
        ctx.style.display = 'block';
        ctx.style.visibility = 'visible';
    }
    
    // Calculate data for bar chart
    const notificationsCount = notificationStats.sent || 0;
    const taskCompletionCount = notificationStats.completed || 0;
    const successRewardsCount = notificationStats.successRewards || taskCompletionCount; // Success rewards = completed tasks
    
    // Update summary values
    if (summaryNotifications) summaryNotifications.textContent = notificationsCount;
    if (summaryCompleted) summaryCompleted.textContent = taskCompletionCount;
    if (summaryRewards) summaryRewards.textContent = successRewardsCount;
    
    notificationChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: [
                '🔔 Notifications',
                '✅ Task Completion',
                '🎉 Success Rewards'
            ],
            datasets: [{
                label: 'Count',
                data: [
                    notificationsCount,
                    taskCompletionCount,
                    successRewardsCount
                ],
                backgroundColor: [
                    'rgba(102, 126, 234, 0.9)',  // Blue for notifications
                    'rgba(76, 175, 80, 0.9)',    // Green for task completion
                    'rgba(255, 193, 7, 0.9)'     // Gold for success rewards
                ],
                borderColor: [
                    'rgba(102, 126, 234, 1)',
                    'rgba(76, 175, 80, 1)',
                    'rgba(255, 193, 7, 1)'
                ],
                borderWidth: 2,
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: 'rgba(0, 0, 0, 0.85)',
                    padding: 15,
                    titleFont: {
                        size: 15,
                        weight: 'bold'
                    },
                    bodyFont: {
                        size: 14
                    },
                    callbacks: {
                        label: function(context) {
                            const value = context.parsed.y || 0;
                            return `Count: ${value}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1,
                        font: {
                            size: 12
                        },
                        color: '#666'
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    }
                },
                x: {
                    ticks: {
                        font: {
                            size: 13,
                            weight: '500'
                        },
                        color: '#333'
                    },
                    grid: {
                        display: false
                    }
                }
            },
            animation: {
                duration: 1000
            }
        }
    });
}

function updateChart() {
    if (!notificationChart) return;
    
    const notificationsCount = notificationStats.sent || 0;
    const taskCompletionCount = notificationStats.completed || 0;
    const successRewardsCount = notificationStats.successRewards || taskCompletionCount;
    
    // Update data
    notificationChart.data.datasets[0].data = [
        notificationsCount,
        taskCompletionCount,
        successRewardsCount
    ];
    
    // Update summary values
    updateChartSummary();
    
    notificationChart.update('active');
}

function updateChartSummary() {
    const notificationsCount = notificationStats.sent || 0;
    const taskCompletionCount = notificationStats.completed || 0;
    const successRewardsCount = notificationStats.successRewards || taskCompletionCount;
    
    if (summaryNotifications) summaryNotifications.textContent = notificationsCount;
    if (summaryCompleted) summaryCompleted.textContent = taskCompletionCount;
    if (summaryRewards) summaryRewards.textContent = successRewardsCount;
}
