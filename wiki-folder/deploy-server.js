// Build Helper Server
// Provides HTTP endpoint for TiddlyWiki to trigger local wiki build

const http = require('http');
const { spawn } = require('child_process');
const path = require('path');

const PORT = 3001;
const WIKI_FOLDER = path.dirname(__filename);
const BUILD_LOCAL_SCRIPT = path.join(WIKI_FOLDER, 'build-local.ps1');

const server = http.createServer((req, res) => {
    // CORS headers for TiddlyWiki to call this
    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Content-Type': 'application/json'
    };

    if (req.method === 'OPTIONS') {
        res.writeHead(200, corsHeaders);
        res.end();
        return;
    }

    if (req.url === '/build-local' && (req.method === 'GET' || req.method === 'POST')) {
        console.log('\n[BUILD] Publishing wiki locally...');

        const ps = spawn('powershell', [
            '-ExecutionPolicy', 'Bypass',
            '-File', BUILD_LOCAL_SCRIPT
        ]);

        let output = '';
        let errorOutput = '';

        ps.stdout.on('data', (data) => {
            const text = data.toString();
            output += text;
            process.stdout.write(text);
        });

        ps.stderr.on('data', (data) => {
            const text = data.toString();
            errorOutput += text;
            process.stderr.write(text);
        });

        ps.on('close', (code) => {
            if (code === 0) {
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                    success: true,
                    message: 'Wiki published! Check git folder for vegavaultwiki.html',
                    output: output
                }));
            } else {
                res.writeHead(500, corsHeaders);
                res.end(JSON.stringify({
                    success: false,
                    message: 'Build failed!',
                    output: output,
                    error: errorOutput
                }));
            }
        });

        ps.on('error', (err) => {
            console.error('[BUILD] Error:', err);
            res.writeHead(500, corsHeaders);
            res.end(JSON.stringify({
                success: false,
                message: 'Failed to start script',
                error: err.message
            }));
        });

    } else if (req.url === '/status') {
        res.writeHead(200, corsHeaders);
        res.end(JSON.stringify({ status: 'ready', port: PORT }));

    } else {
        res.writeHead(404, corsHeaders);
        res.end(JSON.stringify({ error: 'Not found' }));
    }
});

server.listen(PORT, '127.0.0.1', () => {
    console.log('========================================');
    console.log('  BUILD HELPER SERVER');
    console.log('========================================');
    console.log(`Listening on http://127.0.0.1:${PORT}`);
    console.log('');
    console.log('Endpoints:');
    console.log(`  POST http://127.0.0.1:${PORT}/build-local  - Build production wiki`);
    console.log(`  GET  http://127.0.0.1:${PORT}/status       - Server status`);
    console.log('');
    console.log('Press Ctrl+C to stop');
    console.log('========================================');
});
