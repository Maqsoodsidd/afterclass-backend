const express = require('express');
const { MongoClient } = require('mongodb');
const path = require('path');
const app = express();
const port = process.env.PORT || 3000;

// middleware
app.use(function (req, res, next) {
    console.log(new Date(), req.method, req.url);
    next();
});

app.use(express.json());

app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS, POST, PUT, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

// Show lesson images
const imagePath = path.resolve(__dirname, 'images');
app.use('/images', express.static(imagePath));

// Handle missing images
app.use('/images', function(req, res) {
    res.status(404).send('Image not found');
});

app.get('/', function (req, res) {
    res.json({ message: 'AfterClass API is running' });
});

async function startServer() {
    const uri = process.env.MONGODB_URI;
    const client = new MongoClient(uri);
    await client.connect();

    const db = client.db('afterclass');
    const lessons = db.collection('lesson');
    const orders = db.collection('order');
    const teachers = db.collection('teacher');

    app.get('/lessons', async function (req, res) {
        const results = await lessons.find({}).sort({ id: 1 }).toArray();
        res.json(results);
    });

    // Search lessons
    app.get('/search', async function(req, res) {
        const search = String(req.query.q || '').trim().toLowerCase();
        const results = await lessons.find({}).toArray();

        const matches = results.filter(lesson => {
            return lesson.topic.toLowerCase().includes(search) ||
                lesson.location.toLowerCase().includes(search) ||
                lesson.price.toFixed(2).includes(search) ||
                String(lesson.space).includes(search) ||
                lesson.lecturer.toLowerCase().includes(search);
        });

        res.json(matches);
});

    // Get all teachers
    app.get('/teachers', async function(req, res) {
        const results = await teachers.find({}).toArray();
        res.json(results);
});

    // Get the number of spaces booked for a lesson
    app.get('/enrolment/:lessonid', async function(req, res) {
        const lessonId = Number(req.params.lessonid);
        const results = await orders.find({
            'items.lessonId': lessonId
        }).toArray();

        let enrolment = 0;

        for (const order of results) {
            for (const item of order.items) {
                if (item.lessonId === lessonId) {
                    enrolment += item.spaces;
                }
            }
        }

    res.json({ lessonId: lessonId, enrolment: enrolment });
});

    app.post('/orders', async function (req, res) {
        const { name, phone, items } = req.body || {};
        const namePattern = /^[A-Za-z]+( +[A-Za-z]+)*$/;
        const phonePattern = /^[0-9]{10}$/;
        
        if (typeof name !== 'string' || !namePattern.test(name.trim())) {
            return res.status(400).json({ error: 'Invalid name' });
        }

        if (typeof phone !== 'string' || !phonePattern.test(phone)) {
            return res.status(400).json({ error: 'Invalid phone number' });
        }

        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'Cart is empty' });
        }

        const bookings = [];
        for (const item of items) {
            if (!item || !Number.isSafeInteger(item.lessonId) || item.lessonId < 1) {
                return res.status(400).json({ error: 'Invalid lesson ID' });
            }

            if (!Number.isSafeInteger(item.spaces) || item.spaces < 1) {
                return res.status(400).json({ error: 'Invalid number of spaces' });
            }

        const lesson = await lessons.findOne({ id: item.lessonId });
            if (!lesson || item.spaces > lesson.space) {
                return res.status(400).json({ error: 'Lesson unavailable' });
            }

            if (bookings.some(booking => booking.lessonId === item.lessonId)) {
                return res.status(400).json({ error: 'Duplicate lesson ID' });
            }    

            bookings.push({ lessonId: item.lessonId, spaces: item.spaces });
        }

        const result = await orders.insertOne({
            name: name.trim(),
            phone: phone,
            items: bookings
        });

        res.status(201).json({ orderId: result.insertedId });
    });

    // Update lesson details
    app.put('/lessons/:id', async function (req, res) {
        const id = Number(req.params.id);
        const updates = req.body || {};
        const fields = Object.keys(updates);
        const allowedFields = ['topic', 'location', 'price', 'space', 'lecturer', 'image'];

        if (fields.length === 0) {
            return res.status(400).json({ error: 'No changes provided' });
        }

        for (const field of fields) {
            if (!allowedFields.includes(field)) {
                return res.status(400).json({ error: 'Invalid field' });
            }
        }

        if (updates.price !== undefined &&
            (!Number.isFinite(updates.price) || updates.price < 0)) {
            return res.status(400).json({ error: 'Invalid price' });
        }

        if (updates.space !== undefined &&
            (!Number.isInteger(updates.space) || updates.space < 0)) {
            return res.status(400).json({ error: 'Invalid spaces' });
        }

        const result = await lessons.updateOne(
            { id: id },
            { $set: updates }
        );

        if (result.matchedCount === 0) {
            return res.status(404).json({ error: 'Lesson not found' });
        }

        res.json({ message: 'Lesson updated' });
    });

    app.use(function (err, req, res, next) {
        if (err.type === 'entity.parse.failed') {
            return res.status(400).json({ error: 'Invalid JSON' });
        }
        console.error(err.message);
        res.status(500).json({ error: 'Server error' });
    });

    app.listen(port, function () {
        console.log('Connected to Server. AfterClass API listening on port ' + port);
    });
}

startServer().catch(function (error) {
    console.error('Server startup failed:', error.message);
    process.exitCode = 1;
});
