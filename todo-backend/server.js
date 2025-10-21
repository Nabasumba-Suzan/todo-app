const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// SQLite Database
const db = new sqlite3.Database('./todos.db', (err) => {
    if (err) {
        console.error('❌ Error opening database:', err.message);
    } else {
        console.log('✅ Connected to SQLite database');
        // Create table if not exists with proper schema
        db.run(`CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            completed BOOLEAN DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`, (err) => {
            if (err) {
                console.error('Error creating table:', err);
            } else {
                console.log('✅ Tasks table ready');
            }
        });
    }
});

// API Routes

// GET all tasks - Convert SQLite boolean (0/1) to JavaScript boolean
app.get('/api/tasks', (req, res) => {
    const query = 'SELECT * FROM tasks ORDER BY created_at DESC';
    db.all(query, [], (err, rows) => {
        if (err) {
            console.error('Error fetching tasks:', err);
            res.status(500).json({ error: 'Failed to fetch tasks' });
            return;
        }
        
        // Convert SQLite boolean (0/1) to JavaScript boolean
        const tasks = rows.map(task => ({
            id: task.id,
            title: task.title,
            completed: Boolean(task.completed), // Convert 0/1 to false/true
            created_at: task.created_at
        }));
        
        console.log(`📤 Sending ${tasks.length} tasks to frontend`);
        console.log('Tasks status:', tasks.map(t => ({ id: t.id, title: t.title, completed: t.completed })));
        res.json(tasks);
    });
});

// POST new task - Always starts as NOT completed (pending)
app.post('/api/tasks', (req, res) => {
    const { title } = req.body;
    
    if (!title || title.trim() === '') {
        res.status(400).json({ error: 'Task title is required' });
        return;
    }

    const query = 'INSERT INTO tasks (title, completed) VALUES (?, ?)';
    // Always start with completed = 0 (false) - meaning PENDING
    db.run(query, [title.trim(), 0], function(err) {
        if (err) {
            console.error('Error creating task:', err);
            res.status(500).json({ error: 'Failed to create task' });
            return;
        }
        
        // Return the newly created task with completed: false (PENDING)
        const newTask = {
            id: this.lastID,
            title: title.trim(),
            completed: false, // This ensures it starts as pending
            created_at: new Date().toISOString()
        };
        
        console.log(`✅ Created new task: "${title.trim()}" (ID: ${this.lastID}) - Status: PENDING`);
        res.status(201).json(newTask);
    });
});

// PUT update task (toggle complete status)
app.put('/api/tasks/:id', (req, res) => {
    const taskId = req.params.id;
    
    console.log(`🔄 Toggling completion for task ID: ${taskId}`);
    
    // First get the current task to toggle the completed status
    const getQuery = 'SELECT * FROM tasks WHERE id = ?';
    db.get(getQuery, [taskId], (err, task) => {
        if (err) {
            console.error('Error fetching task:', err);
            res.status(500).json({ error: 'Failed to update task' });
            return;
        }
        
        if (!task) {
            console.error(`❌ Task not found: ${taskId}`);
            res.status(404).json({ error: 'Task not found' });
            return;
        }
        
        // Toggle the completed status (0 becomes 1, 1 becomes 0)
        const newCompleted = task.completed ? 0 : 1;
        const statusText = newCompleted ? 'COMPLETED' : 'PENDING';
        
        console.log(`🔄 Task "${task.title}" - Changing completed from ${task.completed} to ${newCompleted} (${statusText})`);
        
        const updateQuery = 'UPDATE tasks SET completed = ? WHERE id = ?';
        db.run(updateQuery, [newCompleted, taskId], (err) => {
            if (err) {
                console.error('Error updating task:', err);
                res.status(500).json({ error: 'Failed to update task' });
                return;
            }
            
            // Return the updated task with proper boolean conversion
            const updatedTask = {
                id: parseInt(taskId),
                title: task.title,
                completed: Boolean(newCompleted), // Convert to boolean
                created_at: task.created_at
            };
            
            console.log(`✅ Updated task: "${task.title}" - Status: ${statusText}`);
            res.json(updatedTask);
        });
    });
});

// PATCH endpoint to mark task as completed
app.patch('/api/tasks/:id/complete', (req, res) => {
    const taskId = req.params.id;
    
    console.log(`✅ Marking task ID: ${taskId} as COMPLETED`);
    
    const updateQuery = 'UPDATE tasks SET completed = 1 WHERE id = ?';
    db.run(updateQuery, [taskId], function(err) {
        if (err) {
            console.error('Error marking task as completed:', err);
            res.status(500).json({ error: 'Failed to mark task as completed' });
            return;
        }
        
        if (this.changes === 0) {
            console.error(`❌ Task not found: ${taskId}`);
            res.status(404).json({ error: 'Task not found' });
            return;
        }
        
        console.log(`✅ Task ${taskId} marked as COMPLETED`);
        res.json({ message: 'Task marked as completed', completed: true });
    });
});

// PATCH endpoint to mark task as pending
app.patch('/api/tasks/:id/pending', (req, res) => {
    const taskId = req.params.id;
    
    console.log(`⏳ Marking task ID: ${taskId} as PENDING`);
    
    const updateQuery = 'UPDATE tasks SET completed = 0 WHERE id = ?';
    db.run(updateQuery, [taskId], function(err) {
        if (err) {
            console.error('Error marking task as pending:', err);
            res.status(500).json({ error: 'Failed to mark task as pending' });
            return;
        }
        
        if (this.changes === 0) {
            console.error(`❌ Task not found: ${taskId}`);
            res.status(404).json({ error: 'Task not found' });
            return;
        }
        
        console.log(`⏳ Task ${taskId} marked as PENDING`);
        res.json({ message: 'Task marked as pending', completed: false });
    });
});

// DELETE task
app.delete('/api/tasks/:id', (req, res) => {
    const taskId = req.params.id;
    
    console.log(`🗑️ Deleting task ID: ${taskId}`);
    
    const query = 'DELETE FROM tasks WHERE id = ?';
    db.run(query, [taskId], function(err) {
        if (err) {
            console.error('Error deleting task:', err);
            res.status(500).json({ error: 'Failed to delete task' });
            return;
        }
        
        if (this.changes === 0) {
            console.error(`❌ Task not found for deletion: ${taskId}`);
            res.status(404).json({ error: 'Task not found' });
            return;
        }
        
        console.log(`✅ Deleted task ID: ${taskId}`);
        res.json({ message: 'Task deleted successfully' });
    });
});

// GET task statistics
app.get('/api/stats', (req, res) => {
    const statsQuery = `
        SELECT 
            COUNT(*) as total,
            SUM(completed) as completed,
            COUNT(*) - SUM(completed) as pending
        FROM tasks
    `;
    
    db.get(statsQuery, [], (err, row) => {
        if (err) {
            console.error('Error fetching stats:', err);
            res.status(500).json({ error: 'Failed to fetch statistics' });
            return;
        }
        
        const stats = {
            total: row.total || 0,
            completed: row.completed || 0,
            pending: row.pending || 0,
            completionRate: row.total ? Math.round((row.completed / row.total) * 100) : 0
        };
        
        console.log(`📊 Statistics: ${stats.completed}/${stats.total} completed (${stats.completionRate}%)`);
        res.json(stats);
    });
});

// Serve the main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Todo App running on http://localhost:${PORT}`);
    console.log(`📊 Using SQLite database: todos.db`);
    console.log(`💡 Backend ready with proper task status handling`);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n👋 Shutting down server...');
    db.close();
    process.exit(0);
});