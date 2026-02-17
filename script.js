/**
 * ============================================
 * TODO APP WITH LOCAL STORAGE
 * ============================================
 * A modern Todo application using vanilla JavaScript
 * Features: Add, Edit, Delete, Filter, Local Storage persistence
 */

// ============================================
// STATE MANAGEMENT
// ============================================

class TodoApp {
    constructor() {
        // Application state
        this.tasks = [];
        this.filteredTasks = [];
        this.currentFilter = 'all';
        this.editingTaskId = null;
        this.currentMonth = new Date();
        this.monthFilter = { year: this.currentMonth.getFullYear(), month: this.currentMonth.getMonth() };
        this.selectedDateFilter = null; // ISO yyyy-mm-dd of selected calendar day
        this.visits = [];

        // DOM Elements
        this.elements = {
            taskForm: document.getElementById('taskForm'),
            taskTitle: document.getElementById('taskTitle'),
            taskDesc: document.getElementById('taskDesc'),
            charCount: document.getElementById('charCount'),
            errorMessage: document.getElementById('errorMessage'),
            tasksList: document.getElementById('tasksList'),
            emptyState: document.getElementById('emptyState'),
            noFilter: document.getElementById('noFilter'),
            totalTasks: document.getElementById('totalTasks'),
            completedTasks: document.getElementById('completedTasks'),
            clearBtn: document.getElementById('clearBtn'),
            filterBtns: document.querySelectorAll('.filter-btn'),
            editModal: document.getElementById('editModal'),
            editForm: document.getElementById('editForm'),
            editInput: document.getElementById('editInput'),
            cancelBtn: document.getElementById('cancelBtn'),
            modalClose: document.querySelector('.modal-close'),
            modalOverlay: document.querySelector('.modal-overlay'),
            toast: document.getElementById('toast'),
            // Calendar elements
            prevMonth: document.getElementById('prevMonth'),
            nextMonth: document.getElementById('nextMonth'),
            currentMonthLabel: document.getElementById('currentMonth'),
            calendarDays: document.getElementById('calendarDays'),
            // Chart elements
            visitChart: document.getElementById('visitChart'),
            tasksChart: document.getElementById('tasksChart'),
        };

        // Configuration
        this.config = {
            localStorageKey: 'todoAppTasks',
            visitsStorageKey: 'todoAppVisits',
            debounceDelay: 300,
            taskTimeWarningPercent: 0.6, // 60% of created time = orange warning
        };

        // Initialize
        this.init();
    }

    /**
     * Initialize the application
     */
    init() {
        this.loadTasksFromStorage();
        this.loadVisitsFromStorage();
        this.recordVisit();
        this.attachEventListeners();
        this.renderCalendar();
        this.renderCharts();
        this.render();
        this.updateStats();
    }

    /**
     * Attach all event listeners
     */
    attachEventListeners() {
        // Form submission
        this.elements.taskForm.addEventListener('submit', (e) => this.handleAddTask(e));

        // Filter buttons
        this.elements.filterBtns.forEach(btn => {
            btn.addEventListener('click', (e) => this.setFilter(e.target.dataset.filter));
        });

        // Clear all tasks button
        this.elements.clearBtn.addEventListener('click', () => this.clearAllTasks());

        // Modal controls
        this.elements.editForm.addEventListener('submit', (e) => this.handleSaveEdit(e));
        this.elements.cancelBtn.addEventListener('click', () => this.closeEditModal());
        this.elements.modalClose.addEventListener('click', () => this.closeEditModal());
        this.elements.modalOverlay.addEventListener('click', () => this.closeEditModal());

        // Close modal on Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !this.elements.editModal.classList.contains('hidden')) {
                this.closeEditModal();
            }
        });

        // Prevent modal close when clicking on modal content
        this.elements.editModal.querySelector('.modal-content').addEventListener('click', (e) => {
            e.stopPropagation();
        });

        // Calendar navigation
        if (this.elements.prevMonth) {
            this.elements.prevMonth.addEventListener('click', () => this.goToPreviousMonth());
        }
        if (this.elements.nextMonth) {
            this.elements.nextMonth.addEventListener('click', () => this.goToNextMonth());
        }
    }

    /**
     * Handle adding a new task
     * @param {Event} e - Form submission event
     */
    handleAddTask(e) {
        e.preventDefault();

        const title = (this.elements.taskTitle?.value || '').trim();
        const desc = (this.elements.taskDesc?.value || '').trim();

        // Validation: both required
        if (!title && !desc) {
            this.showError('Enter a title and a description');
            return;
        }
        if (!title) {
            this.showError('Enter a title');
            return;
        }
        if (!desc) {
            this.showError('Enter a description');
            return;
        }
        if (title.length > 100) {
            this.showError('Title cannot exceed 100 characters');
            return;
        }
        if (desc.length > 300) {
            this.showError('Description cannot exceed 300 characters');
            return;
        }

        // Create task object
        const task = {
            id: Date.now(),
            title,
            description: desc,
            completed: false,
            createdAt: new Date().toISOString(),
        };

        // Add to tasks array
        this.tasks.unshift(task);

        // Save to storage
        this.saveTasksToStorage();

        // Update UI
        this.clearError();
        if (this.elements.taskTitle) this.elements.taskTitle.value = '';
        if (this.elements.taskDesc) this.elements.taskDesc.value = '';
        this.render();
        this.showToast('Task added successfully', 'success');
        this.updateStats();

        // Focus back to title input
        if (this.elements.taskTitle) this.elements.taskTitle.focus();
    }

    /**
     * Update character count display
     * @param {Event} e - Input event
     */
    updateCharCount(e) {
        // Deprecated with title/description split; keeping stub if needed later
        return;
    }

    /**
     * Handle task completion toggle
     * @param {number} taskId - Task ID
     */
    handleToggleComplete(taskId) {
        const task = this.tasks.find(t => t.id === taskId);
        if (task) {
            task.completed = !task.completed;
            this.saveTasksToStorage();
            this.render();
            this.updateStats();

            const message = task.completed ? 'Task marked as completed' : 'Task marked as incomplete';
            this.showToast(message, 'success');
        }
    }

    /**
     * Open edit modal for a task
     * @param {number} taskId - Task ID
     */
    openEditModal(taskId) {
        const task = this.tasks.find(t => t.id === taskId);
        if (task) {
            this.editingTaskId = taskId;
            const et = document.getElementById('editTitle');
            const ed = document.getElementById('editDesc');
            if (et) et.value = task.title || task.text || '';
            if (ed) ed.value = task.description || '';
            this.elements.editModal.classList.remove('hidden');
            if (et) { et.focus(); et.select(); }
        }
    }

    /**
     * Close edit modal
     */
    closeEditModal() {
        this.elements.editModal.classList.add('hidden');
        this.editingTaskId = null;
        this.elements.editInput.value = '';
    }

    /**
     * Handle saving edited task
     * @param {Event} e - Form submission event
     */
    handleSaveEdit(e) {
        e.preventDefault();

        const et = document.getElementById('editTitle');
        const ed = document.getElementById('editDesc');
        const newTitle = (et?.value || '').trim();
        const newDesc = (ed?.value || '').trim();

        // Validation: both required
        if (!newTitle && !newDesc) {
            this.showError('Enter a title and a description');
            return;
        }
        if (!newTitle) {
            this.showError('Enter a title');
            return;
        }
        if (!newDesc) {
            this.showError('Enter a description');
            return;
        }
        if (newTitle.length > 100) {
            this.showError('Title cannot exceed 100 characters');
            return;
        }
        if (newDesc.length > 300) {
            this.showError('Description cannot exceed 300 characters');
            return;
        }

        // Update task
        const task = this.tasks.find(t => t.id === this.editingTaskId);
        if (task) {
            task.title = newTitle;
            task.description = newDesc;
            this.saveTasksToStorage();
            this.render();
            this.closeEditModal();
            this.showToast('Task updated successfully', 'success');
        }
    }

    /**
     * Handle task deletion
     * @param {number} taskId - Task ID
     */
    handleDeleteTask(taskId) {
        // Confirmation dialog
        const task = this.tasks.find(t => t.id === taskId);
        if (!task) return;

        if (confirm(`Are you sure you want to delete "${task.text}"?`)) {
            this.tasks = this.tasks.filter(t => t.id !== taskId);
            this.saveTasksToStorage();
            this.render();
            this.updateStats();
            this.showToast('Task deleted successfully', 'success');
        }
    }

    /**
     * Set filter for tasks
     * @param {string} filter - Filter type: 'all', 'active', 'completed'
     */
    setFilter(filter) {
        this.currentFilter = filter;

        // Update active button
        this.elements.filterBtns.forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.filter === filter) {
                btn.classList.add('active');
            }
        });

        this.render();
    }

    /**
     * Filter tasks based on current filter
     * @returns {Array} - Filtered tasks
     */
    getFilteredTasks() {
        let base;
        switch (this.currentFilter) {
            case 'active':
                base = this.tasks.filter(t => !t.completed);
                break;
            case 'completed':
                base = this.tasks.filter(t => t.completed);
                break;
            case 'all':
            default:
                base = this.tasks;
        }
        // Apply month filter based on currently displayed calendar month
        if (this.monthFilter) {
            base = base.filter(t => {
                const d = new Date(t.createdAt);
                return d.getFullYear() === this.monthFilter.year && d.getMonth() === this.monthFilter.month;
            });
        }
        if (this.selectedDateFilter) {
            base = base.filter(t => new Date(t.createdAt).toISOString().split('T')[0] === this.selectedDateFilter);
        }
        return base;
    }

    /**
     * Clear all completed tasks
     */
    clearCompleted() {
        const completedCount = this.tasks.filter(t => t.completed).length;

        if (completedCount === 0) {
            this.showToast('No completed tasks to clear', 'warning');
            return;
        }

        if (confirm(`Delete ${completedCount} completed task(s)?`)) {
            this.tasks = this.tasks.filter(t => !t.completed);
            this.saveTasksToStorage();
            this.render();
            this.updateStats();
            this.showToast('Completed tasks cleared', 'success');
        }
    }

    /**
     * Render the todo list
     */
    render() {
        const filteredTasks = this.getFilteredTasks();

        // Clear list
        this.elements.tasksList.innerHTML = '';

        // Show/hide empty states
        if (this.tasks.length === 0) {
            this.elements.emptyState.classList.remove('hidden');
            this.elements.noFilter.classList.add('hidden');
            this.elements.clearBtn.disabled = true;
            return;
        }

        this.elements.emptyState.classList.add('hidden');

        if (filteredTasks.length === 0) {
            // Customize empty state message based on selected day
            const noFilterEl = this.elements.noFilter;
            if (noFilterEl) {
                const titleEl = noFilterEl.querySelector('h3');
                const textEl = noFilterEl.querySelector('p');
                if (this.selectedDateFilter) {
                    const d = new Date(this.selectedDateFilter);
                    const dateStr = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
                    if (titleEl) titleEl.textContent = 'No tasks on this day';
                    if (textEl) textEl.textContent = `No tasks found for ${dateStr}`;
                } else {
                    if (titleEl) titleEl.textContent = 'No tasks found';
                    if (textEl) textEl.textContent = 'Try a different filter';
                }
            }
            this.elements.noFilter.classList.remove('hidden');
            this.elements.clearBtn.disabled = true;
            return;
        }

        this.elements.noFilter.classList.add('hidden');

        // Enable clear button if there are any tasks
        this.elements.clearBtn.disabled = this.tasks.length === 0;

        // Render tasks
        filteredTasks.forEach(task => {
            const taskElement = this.createTaskElement(task);
            this.elements.tasksList.appendChild(taskElement);
        });
    }

    /**
     * Create a task DOM element
     * @param {Object} task - Task object
     * @returns {HTMLElement} - Task element
     */
    createTaskElement(task) {
        const li = document.createElement('li');
        
        // Calculate task status
        const taskStatus = this.getTaskStatus(task);
        
        li.className = `task-item ${task.completed ? 'completed' : ''} status-${taskStatus.status}`;
        li.dataset.taskId = task.id;

        // Format date
        const createdDate = new Date(task.createdAt);
        const dateStr = createdDate.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
        const title = task.title || task.text || '';
        const desc = task.description || '';

        const statusLabel = {
            'green': '✓',
            'orange': '⚠',
            'red': '✕',
        };

        li.innerHTML = `
            <input 
                type="checkbox" 
                class="task-checkbox" 
                ${task.completed ? 'checked' : ''}
                aria-label="Complete task"
            >
            <div class="task-content">
                <span class="task-text"><strong>${this.escapeHtml(title)}</strong></span>
                <span class="task-date">${dateStr}</span>
                <span class="task-desc">${this.escapeHtml(desc)}</span>
            </div>
            <div class="task-status-indicator" title="${taskStatus.message}">
                ${statusLabel[taskStatus.status]}
            </div>
            <div class="task-actions">
                <button class="task-btn task-btn-edit" aria-label="Edit task" title="Edit">✎</button>
                <button class="task-btn task-btn-delete" aria-label="Delete task" title="Delete">🗑</button>
            </div>
        `;

        // Attach event listeners
        const checkbox = li.querySelector('.task-checkbox');
        const editBtn = li.querySelector('.task-btn-edit');
        const deleteBtn = li.querySelector('.task-btn-delete');

        checkbox.addEventListener('change', () => this.handleToggleComplete(task.id));
        editBtn.addEventListener('click', () => this.openEditModal(task.id));
        deleteBtn.addEventListener('click', () => this.handleDeleteTask(task.id));

        return li;
    }

    /**
     * Update statistics display
     */
    updateStats() {
        const total = this.tasks.length;
        const completed = this.tasks.filter(t => t.completed).length;

        this.elements.totalTasks.textContent = total;
        this.elements.completedTasks.textContent = completed;
    }

    /**
     * Get task status based on time elapsed
     * @param {Object} task - Task object
     * @returns {Object} - Status object with status and message
     */
    getTaskStatus(task) {
        if (task.completed) {
            return { status: 'green', message: 'Task completed' };
        }

        const createdTime = new Date(task.createdAt).getTime();
        const currentTime = new Date().getTime();
        const elapsedTime = currentTime - createdTime;
        
        // Calculate time percentage (based on a reference period: 7 days)
        const referencePeriod = 7 * 24 * 60 * 60 * 1000; // 7 days in ms
        const timePercentage = elapsedTime / referencePeriod;

        if (timePercentage >= 1) {
            // Task is overdue (beyond 7 days)
            return { status: 'red', message: 'Task overdue - complete ASAP' };
        } else if (timePercentage >= this.config.taskTimeWarningPercent) {
            // Task is at 60% of warning time
            return { status: 'orange', message: 'Task approaching deadline' };
        } else {
            // Task is on track
            return { status: 'green', message: 'Task on track' };
        }
    }

    /**
     * Record a visit timestamp
     */
    recordVisit() {
        const today = new Date().toISOString().split('T')[0];
        
        if (!this.visits.includes(today)) {
            this.visits.push(today);
            this.saveVisitsToStorage();
        }
    }

    /**
     * Render the calendar for current month
     */
    renderCalendar() {
        const year = this.currentMonth.getFullYear();
        const month = this.currentMonth.getMonth();
        // keep monthFilter in sync if not already
        this.monthFilter = { year, month };

        // Update month label
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                          'July', 'August', 'September', 'October', 'November', 'December'];
        this.elements.currentMonthLabel.textContent = `${monthNames[month]} ${year}`;

        // Get first day of month and number of days
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        // Clear calendar
        this.elements.calendarDays.innerHTML = '';

        // Add empty cells for days before month starts
        for (let i = 0; i < firstDay; i++) {
            const emptyCell = document.createElement('div');
            emptyCell.className = 'calendar-day empty';
            this.elements.calendarDays.appendChild(emptyCell);
        }

        // Get tasks added in this month
        const tasksPerDay = this.getTasksPerDay(year, month);

        // Add days of month
        for (let day = 1; day <= daysInMonth; day++) {
            const dayCell = document.createElement('div');
            dayCell.className = 'calendar-day';
            dayCell.style.cursor = 'pointer';

            // Compute full ISO date for this cell
            const cellDate = new Date(year, month, day);
            const cellIso = new Date(Date.UTC(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate()))
                .toISOString()
                .split('T')[0];
            dayCell.dataset.date = cellIso;
            
            const today = new Date();
            if (day === today.getDate() && month === today.getMonth() && year === today.getFullYear()) {
                dayCell.classList.add('today');
            }

            if (this.selectedDateFilter === cellIso) {
                dayCell.classList.add('calendar-day-selected');
            }

            const tasksCount = tasksPerDay[day] || 0;
            const hasTask = tasksCount > 0;

            if (hasTask) {
                dayCell.classList.add('has-tasks');
            }

            dayCell.innerHTML = `
                <span class="calendar-day-num">${day}</span>
                ${hasTask ? `<span class="calendar-task-count">${tasksCount}</span>` : ''}
            `;

            // Click to toggle selected day filter
            dayCell.addEventListener('click', () => {
                if (this.selectedDateFilter === cellIso) {
                    // unselect date filter
                    this.selectedDateFilter = null;
                } else {
                    this.selectedDateFilter = cellIso;
                }
                this.renderCalendar();
                this.render();
            });

            this.elements.calendarDays.appendChild(dayCell);
        }
    }

    /**
     * Get count of tasks added per day in a month
     * @param {number} year - Year
     * @param {number} month - Month (0-11)
     * @returns {Object} - Object with day as key and task count as value
     */
    getTasksPerDay(year, month) {
        const tasksPerDay = {};

        this.tasks.forEach(task => {
            const taskDate = new Date(task.createdAt);
            if (taskDate.getFullYear() === year && taskDate.getMonth() === month) {
                const day = taskDate.getDate();
                tasksPerDay[day] = (tasksPerDay[day] || 0) + 1;
            }
        });

        return tasksPerDay;
    }

    /**
     * Go to previous month
     */
    goToPreviousMonth() {
        this.currentMonth.setMonth(this.currentMonth.getMonth() - 1);
        this.monthFilter = { year: this.currentMonth.getFullYear(), month: this.currentMonth.getMonth() };
        this.selectedDateFilter = null;
        this.renderCalendar();
        this.render();
    }

    /**
     * Go to next month
     */
    goToNextMonth() {
        this.currentMonth.setMonth(this.currentMonth.getMonth() + 1);
        this.monthFilter = { year: this.currentMonth.getFullYear(), month: this.currentMonth.getMonth() };
        this.selectedDateFilter = null;
        this.renderCalendar();
        this.render();
    }

    /**
     * Render visit frequency and task adding charts
     */
    renderCharts() {
        if (this.elements.visitChart) {
            this.drawVisitChart();
        }
        if (this.elements.tasksChart) {
            this.drawTasksChart();
        }
    }

    /**
     * Draw visit frequency chart
     */
    drawVisitChart() {
        const canvas = this.elements.visitChart;
        const ctx = canvas.getContext('2d');
        const width = canvas.width;
        const height = canvas.height;

        // Get last 7 days visit data
        const visitData = this.getVisitData(7);

        // Clear canvas
        ctx.fillStyle = 'rgba(26, 31, 58, 0.3)';
        ctx.fillRect(0, 0, width, height);

        if (visitData.labels.length === 0) {
            ctx.fillStyle = '#a0a0ff';
            ctx.font = '14px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('No visit data yet', width / 2, height / 2);
            return;
        }

        this.drawChart(ctx, visitData.data, visitData.labels, width, height, '#00d9ff');
    }

    /**
     * Draw task adding chart
     */
    drawTasksChart() {
        const canvas = this.elements.tasksChart;
        const ctx = canvas.getContext('2d');
        const width = canvas.width;
        const height = canvas.height;

        // Get last 7 days tasks data
        const tasksData = this.getTasksData(7);

        // Clear canvas
        ctx.fillStyle = 'rgba(26, 31, 58, 0.3)';
        ctx.fillRect(0, 0, width, height);

        if (tasksData.labels.length === 0) {
            ctx.fillStyle = '#a0a0ff';
            ctx.font = '14px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('No task data yet', width / 2, height / 2);
            return;
        }

        this.drawChart(ctx, tasksData.data, tasksData.labels, width, height, '#39ff14');
    }

    /**
     * Generic chart drawing function
     * @param {CanvasRenderingContext2D} ctx - Canvas context
     * @param {Array} data - Data values
     * @param {Array} labels - Data labels
     * @param {number} width - Canvas width
     * @param {number} height - Canvas height
     * @param {string} color - Bar color
     */
    drawChart(ctx, data, labels, width, height, color) {
        if (data.length === 0) return;

        const padding = 30;
        const graphWidth = width - padding * 2;
        const graphHeight = height - padding * 2;
        const barWidth = graphWidth / data.length;
        const maxValue = Math.max(...data, 1);

        // Draw axes
        ctx.strokeStyle = 'rgba(0, 217, 255, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padding, padding);
        ctx.lineTo(padding, height - padding);
        ctx.lineTo(width - padding, height - padding);
        ctx.stroke();

        // Draw bars
        data.forEach((value, index) => {
            const barHeight = (value / maxValue) * graphHeight;
            const x = padding + index * barWidth + barWidth / 4;
            const y = height - padding - barHeight;

            // Bar background
            ctx.fillStyle = color + '40';
            ctx.fillRect(x, y, barWidth / 2, barHeight);

            // Bar with glow
            ctx.shadowColor = color;
            ctx.shadowBlur = 10;
            ctx.fillStyle = color;
            ctx.fillRect(x, y, barWidth / 2, barHeight);
            ctx.shadowBlur = 0;

            // Label
            ctx.fillStyle = '#e0e0ff';
            ctx.font = '11px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(labels[index], x + barWidth / 4, height - padding + 15);
        });

        // Draw max value marker
        ctx.strokeStyle = 'rgba(0, 217, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(padding, padding);
        ctx.lineTo(width - padding, padding);
        ctx.stroke();
        ctx.setLineDash([]);

        // Max value label
        ctx.fillStyle = '#a0a0ff';
        ctx.font = '10px Arial';
        ctx.textAlign = 'right';
        ctx.fillText(`Max: ${Math.ceil(maxValue)}`, width - padding - 5, padding + 10);
    }

    /**
     * Get visit data for last N days
     * @param {number} days - Number of days
     * @returns {Object} - Object with data and labels
     */
    getVisitData(days) {
        const data = [];
        const labels = [];

        for (let i = days - 1; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];
            const visitCount = this.visits.filter(v => v === dateStr).length;
            
            data.push(visitCount > 0 ? 1 : 0);
            labels.push(date.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 1));
        }

        return { data, labels };
    }

    /**
     * Get task adding data for last N days
     * @param {number} days - Number of days
     * @returns {Object} - Object with data and labels
     */
    getTasksData(days) {
        const data = [];
        const labels = [];

        for (let i = days - 1; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];
            
            const tasksCount = this.tasks.filter(task => {
                const taskDate = new Date(task.createdAt).toISOString().split('T')[0];
                return taskDate === dateStr;
            }).length;
            
            data.push(tasksCount);
            labels.push(date.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 1));
        }

        return { data, labels };
    }

    /**
     * Show error message
     * @param {string} message - Error message
     */
    showError(message) {
        this.elements.errorMessage.textContent = message;
        this.elements.errorMessage.style.display = 'block';

        // Auto-hide after 5 seconds
        setTimeout(() => {
            this.elements.errorMessage.style.display = 'none';
        }, 5000);
    }

    /**
     * Clear error message
     */
    clearError() {
        this.elements.errorMessage.style.display = 'none';
        this.elements.errorMessage.textContent = '';
    }

    /**
     * Show toast notification
     * @param {string} message - Toast message
     * @param {string} type - Toast type: 'success', 'error', 'warning'
     * @param {number} duration - Duration in milliseconds
     */
    showToast(message, type = 'success', duration = 3000) {
        this.elements.toast.textContent = message;
        this.elements.toast.className = `toast ${type}`;

        // Clear timeout if toast is already visible
        if (this.toastTimeout) {
            clearTimeout(this.toastTimeout);
        }

        // Auto-hide after duration
        this.toastTimeout = setTimeout(() => {
            this.elements.toast.classList.add('hidden');
        }, duration);
    }

    /**
     * Escape HTML special characters (XSS prevention)
     * @param {string} text - Text to escape
     * @returns {string} - Escaped text
     */
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /**
     * Save tasks to Local Storage
     */
    saveTasksToStorage() {
        try {
            const serialized = JSON.stringify(this.tasks);
            localStorage.setItem(this.config.localStorageKey, serialized);
        } catch (error) {
            console.error('Failed to save tasks to Local Storage:', error);
            this.showToast('Failed to save tasks', 'error');
        }
    }

    /**
     * Load tasks from Local Storage
     */
    loadTasksFromStorage() {
        try {
            const stored = localStorage.getItem(this.config.localStorageKey);
            this.tasks = stored ? JSON.parse(stored) : [];

            // Validate loaded data
            if (!Array.isArray(this.tasks)) {
                this.tasks = [];
            }
        } catch (error) {
            console.error('Failed to load tasks from Local Storage:', error);
            this.tasks = [];
            this.showToast('Failed to load tasks', 'error');
        }
    }

    /**
     * Load visits from Local Storage
     */
    loadVisitsFromStorage() {
        try {
            const stored = localStorage.getItem(this.config.visitsStorageKey);
            this.visits = stored ? JSON.parse(stored) : [];

            // Validate loaded data
            if (!Array.isArray(this.visits)) {
                this.visits = [];
            }
        } catch (error) {
            console.error('Failed to load visits from Local Storage:', error);
            this.visits = [];
        }
    }

    /**
     * Save visits to Local Storage
     */
    saveVisitsToStorage() {
        try {
            const serialized = JSON.stringify(this.visits);
            localStorage.setItem(this.config.visitsStorageKey, serialized);
        } catch (error) {
            console.error('Failed to save visits to Local Storage:', error);
        }
    }

    /**
     * Export tasks as JSON (for backup)
     * @returns {string} - JSON string of tasks
     */
    exportTasks() {
        return JSON.stringify(this.tasks, null, 2);
    }

    /**
     * Import tasks from JSON
     * @param {string} jsonString - JSON string of tasks
     * @returns {boolean} - Success status
     */
    importTasks(jsonString) {
        try {
            const imported = JSON.parse(jsonString);
            if (Array.isArray(imported)) {
                this.tasks = imported;
                this.saveTasksToStorage();
                this.render();
                this.updateStats();
                return true;
            }
            return false;
        } catch (error) {
            console.error('Failed to import tasks:', error);
            return false;
        }
    }

    /**
     * Clear all tasks
     */
    clearAllTasks() {
        if (confirm('Are you sure you want to delete all tasks? This cannot be undone.')) {
            this.tasks = [];
            this.saveTasksToStorage();
            this.render();
            this.updateStats();
            this.showToast('All tasks cleared', 'success');
        }
    }
}

// ============================================
// APPLICATION INITIALIZATION
// ============================================

// Initialize the app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.todoApp = new TodoApp();
});

// Handle page unload to save any pending changes
window.addEventListener('beforeunload', () => {
    if (window.todoApp) {
        window.todoApp.saveTasksToStorage();
    }
});
