// upload-closets-asset.mjs — Upload dataSets/ATLASdata/US/national-closets.geojson
// to Cesium Ion. Cloned from
//   dataSets/ATLASdata/US/TN/domainData/materialAssistance/upload-to-cesium.js
// but the Ion token is read from process.env.CESIUM_ION_TOKEN (never hardcoded).
//
// Usage:
//   CESIUM_ION_TOKEN=... node scripts/upload-closets-asset.mjs
//   (PowerShell)  $env:CESIUM_ION_TOKEN="..."; node scripts/upload-closets-asset.mjs

import fs from "node:fs";
import https from "node:https";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");

const CESIUM_ION_TOKEN = process.env.CESIUM_ION_TOKEN;
if (!CESIUM_ION_TOKEN) {
    console.error("ERROR: CESIUM_ION_TOKEN is not set.");
    console.error("Set it before running, e.g. (PowerShell):");
    console.error('  $env:CESIUM_ION_TOKEN="<your ion token>"; node scripts/upload-closets-asset.mjs');
    process.exit(1);
}

const FILE_PATH = process.argv[2];
const ASSET_NAME = process.argv[3] || path.basename(process.argv[2]);
const ASSET_DESCRIPTION = process.argv[4] || "National foster closets, diaper banks, and comfort homes (material assistance markers)";

async function uploadToCesiumIon() {
    console.log("=== CESIUM ION UPLOAD ===\n");

    if (!fs.existsSync(FILE_PATH)) {
        console.error(`File not found: ${FILE_PATH}`);
        console.error("Run `node scripts/build-closets-geojson.mjs` first.");
        process.exit(1);
    }

    // Step 1: Create the asset
    console.log("Step 1: Creating asset...");
    const fileStats = fs.statSync(FILE_PATH);
    console.log(`  File size: ${(fileStats.size / 1024).toFixed(1)} KB`);

    const createAssetBody = JSON.stringify({
        name: ASSET_NAME,
        description: ASSET_DESCRIPTION,
        type: "GEOJSON",
        options: { sourceType: "GEOJSON" },
    });

    const createResponse = await makeRequest("POST", "/v1/assets", createAssetBody);
    if (!createResponse.assetMetadata || !createResponse.uploadLocation) {
        console.error("Failed to create asset:", createResponse);
        return;
    }

    const assetId = createResponse.assetMetadata.id;
    const uploadLocation = createResponse.uploadLocation;
    console.log(`  Asset ID: ${assetId}`);
    console.log(`  Upload endpoint: ${uploadLocation.endpoint}`);

    // Step 2: Upload the file
    console.log("\nStep 2: Uploading file...");
    const fileData = fs.readFileSync(FILE_PATH);
    await uploadToS3(uploadLocation, fileData, FILE_PATH);
    console.log("  Upload complete");

    // Step 3: Finalize
    console.log("\nStep 3: Finalizing upload...");
    const completeBody = JSON.stringify({ method: "COMPLETE", keys: [path.basename(FILE_PATH)] });
    await makeRequest("POST", `/v1/assets/${assetId}/uploadComplete`, completeBody);
    console.log("  Upload finalized");

    // Step 4: Poll for tiling completion
    console.log("\nStep 4: Waiting for processing...");
    let status = "AWAITING_FILES";
    let attempts = 0;
    const maxAttempts = 60;
    while (status !== "COMPLETE" && status !== "ERROR" && attempts < maxAttempts) {
        await sleep(5000);
        const assetInfo = await makeRequest("GET", `/v1/assets/${assetId}`);
        status = assetInfo.status;
        attempts++;
        if (attempts % 6 === 0) console.log(`  Status: ${status} (${attempts * 5}s)`);
    }

    const featureCount = JSON.parse(fileData.toString()).features.length;

    if (status === "COMPLETE") {
        console.log(`\n=== SUCCESS ===`);
        console.log(`Asset ID: ${assetId}`);
        console.log(`Name: ${ASSET_NAME}`);
        console.log(`Features: ${featureCount}`);
        console.log(`\nREMINDER: update git/domain-assets.json -> nationalMarkers.closets:`);
        console.log(`  "assetId": ${assetId},`);
        console.log(`  "count": ${featureCount},`);
        console.log(`  bump the "_note" to v4 (2026-06-11).`);
    } else {
        console.log(`\nFinal status: ${status}`);
    }
}

function makeRequest(method, reqPath, body = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: "api.cesium.com",
            port: 443,
            path: reqPath,
            method,
            headers: {
                Authorization: `Bearer ${CESIUM_ION_TOKEN}`,
                "Content-Type": "application/json",
            },
        };
        if (body) options.headers["Content-Length"] = Buffer.byteLength(body);
        const req = https.request(options, res => {
            let data = "";
            res.on("data", c => data += c);
            res.on("end", () => { try { resolve(JSON.parse(data)); } catch { resolve(data); } });
        });
        req.on("error", reject);
        if (body) req.write(body);
        req.end();
    });
}

function uploadToS3(uploadLocation, fileData, filePath) {
    return new Promise((resolve, reject) => {
        const bucket = uploadLocation.bucket;
        const prefix = uploadLocation.prefix;
        const key = prefix + path.basename(filePath);
        const accessKey = uploadLocation.accessKey;
        const secretKey = uploadLocation.secretAccessKey;
        const sessionToken = uploadLocation.sessionToken;

        const hostname = "s3.us-east-1.amazonaws.com";
        const region = "us-east-1";
        const service = "s3";

        const now = new Date();
        const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
        const dateStamp = amzDate.slice(0, 8);

        const method = "PUT";
        const canonicalUri = "/" + bucket + "/" + key;
        const canonicalQuerystring = "";
        const contentType = "application/geo+json";
        const contentHash = crypto.createHash("sha256").update(fileData).digest("hex");

        const canonicalHeaders = [
            `content-type:${contentType}`,
            `host:${hostname}`,
            `x-amz-content-sha256:${contentHash}`,
            `x-amz-date:${amzDate}`,
            `x-amz-security-token:${sessionToken}`,
        ].join("\n") + "\n";

        const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date;x-amz-security-token";

        const canonicalRequest = [
            method, canonicalUri, canonicalQuerystring,
            canonicalHeaders, signedHeaders, contentHash,
        ].join("\n");

        const algorithm = "AWS4-HMAC-SHA256";
        const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
        const stringToSign = [
            algorithm, amzDate, credentialScope,
            crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
        ].join("\n");

        const kDate = crypto.createHmac("sha256", "AWS4" + secretKey).update(dateStamp).digest();
        const kRegion = crypto.createHmac("sha256", kDate).update(region).digest();
        const kService = crypto.createHmac("sha256", kRegion).update(service).digest();
        const kSigning = crypto.createHmac("sha256", kService).update("aws4_request").digest();
        const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");

        const authorization = `${algorithm} Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

        const options = {
            hostname, port: 443, path: canonicalUri, method: "PUT",
            headers: {
                "Content-Type": contentType,
                "Content-Length": fileData.length,
                "x-amz-content-sha256": contentHash,
                "x-amz-date": amzDate,
                "x-amz-security-token": sessionToken,
                Authorization: authorization,
            },
        };

        const req = https.request(options, res => {
            let data = "";
            res.on("data", c => data += c);
            res.on("end", () => {
                if (res.statusCode >= 200 && res.statusCode < 300) resolve(data);
                else {
                    console.log("S3 Response:", res.statusCode, data);
                    reject(new Error(`S3 upload failed: ${res.statusCode}`));
                }
            });
        });
        req.on("error", reject);
        req.write(fileData);
        req.end();
    });
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

uploadToCesiumIon().catch(console.error);
