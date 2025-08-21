// Lightning Habit Tracker - Main JavaScript
class LightningHabitTracker {
    constructor() {
        this.db = null;
        this.habitName = null;
        this.targetDays = null;
        this.currentDate = new Date();
        
        this.init();
    }

    async init() {
        try {
            await this.initDatabase();
            await this.loadSettings();
            this.setupEventListeners();
            this.showInitialView();
        } catch (error) {
            console.error('Failed to initialize app:', error);
        }
    }

    async initDatabase() {
        // Initialize SQL.js
        const SQL = await initSqlJs({
            locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/${file}`
        });

        // Load existing database from localStorage or create new one
        const savedDb = localStorage.getItem('habitTrackerDB');
        if (savedDb) {
            const uint8Array = new Uint8Array(JSON.parse(savedDb));
            this.db = new SQL.Database(uint8Array);
        } else {
            this.db = new SQL.Database();
            this.createTables();
        }
    }

    createTables() {
        // Create tables for settings and completions
        this.db.run(`
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT
            )
        `);

        this.db.run(`
            CREATE TABLE IF NOT EXISTS completions (
                date TEXT PRIMARY KEY,
                completed INTEGER DEFAULT 0
            )
        `);

        this.saveDatabase();
    }

    saveDatabase() {
        const data = this.db.export();
        localStorage.setItem('habitTrackerDB', JSON.stringify(Array.from(data)));
    }

    async loadSettings() {
        const habitResult = this.db.exec("SELECT value FROM settings WHERE key = 'habitName'");
        if (habitResult.length > 0 && habitResult[0].values.length > 0) {
            this.habitName = habitResult[0].values[0][0];
        }

        const targetResult = this.db.exec("SELECT value FROM settings WHERE key = 'targetDays'");
        if (targetResult.length > 0 && targetResult[0].values.length > 0) {
            this.targetDays = parseInt(targetResult[0].values[0][0]);
        }
    }

    setupEventListeners() {
        document.getElementById('startTracking').addEventListener('click', () => {
            const habitInput = document.getElementById('habitInput');
            const targetInput = document.getElementById('targetInput');
            const name = habitInput.value.trim();
            const target = parseInt(targetInput.value);
            
            if (name) {
                this.setHabitName(name);
            }
            if (target && target > 0 && target <= 30) {
                this.setTargetDays(target);
            }
            this.showMainApp();
        });

        document.getElementById('skipSetup').addEventListener('click', () => {
            this.showMainApp();
        });

        document.getElementById('editHabit').addEventListener('click', () => {
            this.showHabitSetup();
        });

        document.getElementById('editTarget').addEventListener('click', () => {
            this.showHabitSetup();
        });

        // Handle Enter key in habit input
        document.getElementById('habitInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                document.getElementById('startTracking').click();
            }
        });
    }

    setHabitName(name) {
        this.habitName = name;
        this.db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('habitName', ?)", [name]);
        this.saveDatabase();
    }

    setTargetDays(target) {
        this.targetDays = target;
        this.db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('targetDays', ?)", [target.toString()]);
        this.saveDatabase();
    }

    showInitialView() {
        if (this.habitName) {
            this.showMainApp();
        } else {
            this.showHabitSetup();
        }
    }

    showHabitSetup() {
        document.getElementById('habitSetup').classList.remove('hidden');
        document.getElementById('habitName').classList.add('hidden');
        document.getElementById('mainApp').classList.add('hidden');
        
        const habitInput = document.getElementById('habitInput');
        const targetInput = document.getElementById('targetInput');
        habitInput.value = this.habitName || '';
        targetInput.value = this.targetDays || '';
        habitInput.focus();
    }

    showMainApp() {
        document.getElementById('habitSetup').classList.add('hidden');
        document.getElementById('mainApp').classList.remove('hidden');
        
        if (this.habitName) {
            document.getElementById('habitName').textContent = this.habitName;
            document.getElementById('habitName').classList.remove('hidden');
        }

        if (this.targetDays) {
            document.getElementById('targetDays').textContent = this.targetDays;
            document.getElementById('targetInfo').classList.remove('hidden');
        }

        this.renderGrid();
        this.updateCounter();
        this.updateProgressBar();
    }

    renderGrid() {
        const grid = document.getElementById('habitGrid');
        grid.innerHTML = '';

        const today = new Date();
        const startDate = new Date(today);
        startDate.setDate(today.getDate() - 29); // 30 days total including today

        // Set start date display
        document.getElementById('startDate').textContent = 
            startDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

        for (let i = 0; i < 30; i++) {
            const date = new Date(startDate);
            date.setDate(startDate.getDate() + i);
            
            const cell = this.createDayCell(date, today);
            grid.appendChild(cell);
        }
    }

    createDayCell(date, today) {
        const cell = document.createElement('div');
        const dateStr = this.formatDate(date);
        const dayNumber = date.getDate();
        
        cell.className = 'day-cell w-10 h-10 rounded-lg flex items-center justify-center text-sm font-medium';
        cell.textContent = dayNumber;
        cell.dataset.date = dateStr;

        // Determine cell state
        const isToday = this.isSameDay(date, today);
        const isFuture = date > today;
        const isCompleted = this.isDateCompleted(dateStr);

        if (isFuture) {
            cell.classList.add('future');
        } else {
            if (isCompleted) {
                cell.classList.add('completed');
            } else {
                cell.classList.add('incomplete');
            }

            if (isToday) {
                cell.classList.add('today');
            }

            // Add click handler for past and present days
            cell.addEventListener('click', () => this.toggleCompletion(dateStr, cell));
        }

        cell.classList.add('fade-in');
        return cell;
    }

    formatDate(date) {
        return date.toISOString().split('T')[0];
    }

    isSameDay(date1, date2) {
        return this.formatDate(date1) === this.formatDate(date2);
    }

    isDateCompleted(dateStr) {
        const result = this.db.exec("SELECT completed FROM completions WHERE date = ?", [dateStr]);
        return result.length > 0 && result[0].values.length > 0 && result[0].values[0][0] === 1;
    }

    toggleCompletion(dateStr, cell) {
        const isCurrentlyCompleted = this.isDateCompleted(dateStr);
        const newState = isCurrentlyCompleted ? 0 : 1;

        this.db.run(
            "INSERT OR REPLACE INTO completions (date, completed) VALUES (?, ?)", 
            [dateStr, newState]
        );
        this.saveDatabase();

        // Update cell appearance
        if (newState === 1) {
            cell.classList.remove('incomplete');
            cell.classList.add('completed');
        } else {
            cell.classList.remove('completed');
            cell.classList.add('incomplete');
        }

        this.updateCounter();
        this.updateProgressBar();
    }

    updateCounter() {
        const today = new Date();
        const startDate = new Date(today);
        startDate.setDate(today.getDate() - 29);

        let completedCount = 0;
        
        for (let i = 0; i < 30; i++) {
            const date = new Date(startDate);
            date.setDate(startDate.getDate() + i);
            
            if (date <= today) {
                const dateStr = this.formatDate(date);
                if (this.isDateCompleted(dateStr)) {
                    completedCount++;
                }
            }
        }

        document.getElementById('completedCount').textContent = completedCount;
        
        // Update counter label based on target
        const counterLabel = document.getElementById('counterLabel');
        if (this.targetDays) {
            counterLabel.textContent = `of ${this.targetDays} days completed`;
        } else {
            counterLabel.textContent = 'days completed';
        }
        
        // Add a subtle animation to the counter when it changes
        const counter = document.getElementById('completedCount');
        counter.style.animation = 'completePulse 0.3s ease-out';
        setTimeout(() => {
            counter.style.animation = '';
        }, 300);
    }

    updateProgressBar() {
        const today = new Date();
        const startDate = new Date(today);
        startDate.setDate(today.getDate() - 29);

        let completedCount = 0;
        let totalPossibleDays = 0;
        
        for (let i = 0; i < 30; i++) {
            const date = new Date(startDate);
            date.setDate(startDate.getDate() + i);
            
            if (date <= today) {
                totalPossibleDays++;
                const dateStr = this.formatDate(date);
                if (this.isDateCompleted(dateStr)) {
                    completedCount++;
                }
            }
        }

        let percentage, progressText;
        
        if (this.targetDays) {
            // Progress toward target
            percentage = Math.round((completedCount / this.targetDays) * 100);
            progressText = `${percentage}% of target (${completedCount}/${this.targetDays})`;
        } else {
            // Progress of available days
            percentage = totalPossibleDays > 0 ? Math.round((completedCount / totalPossibleDays) * 100) : 0;
            progressText = `${percentage}%`;
        }
        
        document.getElementById('progressBar').style.width = `${Math.min(percentage, 100)}%`;
        document.getElementById('progressPercentage').textContent = progressText;
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new LightningHabitTracker();
});