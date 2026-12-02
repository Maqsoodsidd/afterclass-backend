const express = require('express');
const { MongoClient } = require('mongodb');

const app = express();
const port = process.env.PORT || 3000;

app.get('/', function (req, res) {
    res.json({ message: 'AfterClass API is running' });
});

async function startServer() {
    const client = new MongoClient(process.env.MONGODB_URI);
    await client.connect();

    const lessons = client.db('afterclass').collection('lesson');

    app.get('/lessons', async function (req, res) {
        const results = await lessons.find({}).sort({ id: 1 }).toArray();
        res.json(results);
    });

    app.listen(port, function () {
        console.log('Connected to Atlas. AfterClass API listening on port ' + port);
    });
}

startServer().catch(function (error) {
    console.error('Server startup failed:', error.message);
    process.exitCode = 1;
});