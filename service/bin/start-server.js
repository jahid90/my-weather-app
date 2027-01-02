const app = require('../src/app');

// Set the port
const port = process.env.PORT || 3000;

// Start the server
const server = app.listen(port, () => {
    console.log(`Server listening on port ${server.address().port}.`);
});
