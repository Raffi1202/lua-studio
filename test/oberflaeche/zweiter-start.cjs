'use strict'
// Zweiter Start für bedienung.js: Hauptprogramm laden, ohne je ein Fenster zu zeigen
const path = require('path')
const { app } = require('electron')
if (app.dock) app.dock.hide()
app.on('browser-window-created', () => app.exit(9))
require(path.join(process.argv[2] || path.join(__dirname, '..', '..', 'src'), 'main', 'main.js'))
