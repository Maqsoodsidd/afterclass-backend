const express = require('express');
const app = express();
const port = process.env.PORT || 3000;

app.get('/', function (req, res) {
    res.json({ message: 'AfterClass API is running' });
});

app.listen(port, function () {
    console.log('AfterClass API listening on port ' + port);
});