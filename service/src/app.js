// core modules
const fs = require('fs');
const path = require('path');

// npm modules
const express = require('express');
const hbs = require('hbs');
const cors = require('cors');

// disable debug logging in prod
if (process.env.NODE_ENV === 'production') {
    console.debug = (args) => {};
}

// load config
require('./config');

// local modules
const geoService = require('./service/geo');
const weatherService = require('./service/weather');

// Create the app
const app = express();

// Setup app configurations
const staticResourcesPath = path.join(__dirname, '../public');
const viewsPath = path.join(__dirname, './templates/views');
const partialsPath = path.join(__dirname, './templates/partials');

// Configure the app
app.use(cors());
app.use(express.static(staticResourcesPath));
app.set('view engine', 'hbs');
app.set('views', viewsPath);
for (const filename of fs.readdirSync(partialsPath)) {
    const matches = /^([^.]+)\.hbs$/.exec(filename);
    if (!matches) {
        continue;
    }
    const name = matches[1].replace(/[^a-zA-Z0-9-]+/g, '_');
    const template = fs.readFileSync(path.join(partialsPath, filename), 'utf8');
    hbs.registerPartial(name, template);
}

// App routes
const routes = [
    {
        route: '/',
        method: 'GET',
        params: '',
    },
    {
        route: '/ping',
        method: 'GET',
        params: '',
    },
    {
        route: '/about',
        method: 'GET',
        params: '',
    },
    {
        route: '/weather',
        method: 'GET',
        params: 'location=<location>',
    },
];

// Setup the root route
app.get('/', (req, res) => {
    res.render('index', {
        title: 'Weather',
        routes: routes,
    });
});

// Setup the /ping route
app.get('/ping', (req, res) => {
    res.json('OK');
});

// Setup the /about route
app.get('/about', (req, res) => {
    res.render('about', {
        title: 'About',
    });
});

// Setup /weather route
app.get('/weather', async (req, res) => {
    if (!req.query.location) {
        res.send({
            error: 'Required query param: [location] missing.',
        });
        return;
    }

    try {
        const geoResponse = await geoService.get(req.query.location);

        if (geoResponse.error) {
            res.send({ error });
            return;
        }

        const bestMatch = geoResponse.data.locations[0];

        const weatherResponse = await weatherService.get(bestMatch.latLng.lat, bestMatch.latLng.lng);

        if (weatherResponse.error) {
            res.send({ error });
            return;
        }

        res.send({
            data: {
                query: geoResponse.data.providedLocation.location,
                country: bestMatch.adminArea1,
                coordinates: {
                    latitude: bestMatch.latLng.lat,
                    longitude: bestMatch.latLng.lng,
                },
                weather: weatherResponse.data.currently,
            },
        });
        return;
    } catch (error) {
        res.send({ error });
        return;
    }
});

module.exports = app;
