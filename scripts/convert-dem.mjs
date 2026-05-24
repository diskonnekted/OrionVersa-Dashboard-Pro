/**
 * Convert DEM TIF to GeoJSON slope points
 * Requires: npm install sharp
 * 
 * Usage: node scripts/convert-dem.mjs <input.tif> <output.geojson> [resolution]
 * Example: node scripts/convert-dem.mjs dem_banjarnegara.tif public/data/dem-slope.geojson 0.001
 */

import fs from 'fs';
import path from 'path';

// Check dependencies
try {
  await import('sharp');
} catch {
  console.error('Installing sharp...');
  const { execSync } = await import('child_process');
  execSync('npm install sharp', { stdio: 'inherit' });
}

const { default: sharp } = await import('sharp');

async function convertDEMToSlopePoints(inputFile, outputFile, resolution = 0.001) {
  console.log(`Converting DEM: ${inputFile}`);
  
  try {
    // Get image metadata
    const metadata = await sharp(inputFile).metadata();
    console.log(`DEM Size: ${metadata.width}x${metadata.height}`);
    console.log(`Format: ${metadata.format}`);
    
    if (metadata.format !== 'tiff') {
      console.error('Error: Input must be a GeoTIFF file');
      process.exit(1);
    }
    
    // Check if geotiff has geospatial info
    if (!metadata.tifffields || !metadata.tifffields.ModelPixelScale) {
      console.warn('Warning: GeoTIFF might not have proper geospatial metadata');
    }
    
    console.log('This script requires GDAL for proper conversion.');
    console.log('Please install GDAL first:');
    console.log('  - Windows: Download from https://gdal.org/download.html');
    console.log('  - Or use QGIS which includes GDAL');
    console.log('');
    console.log('Then run:');
    console.log('  gdaldem slope input.tif slope.tif');
    console.log('  gdal_translate -of XYZ slope.tif slope.txt');
    console.log('');
    console.log('Or use the simpler Python script: convert-dem-python.py');
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Parse arguments
const args = process.argv.slice(2);
if (args.length < 2) {
  console.log('Usage: node scripts/convert-dem.mjs <input.tif> <output.geojson> [resolution]');
  console.log('Example: node scripts/convert-dem.mjs dem.tif public/data/dem-slope.geojson 0.001');
  process.exit(1);
}

const inputFile = args[0];
const outputFile = args[1];
const resolution = parseFloat(args[2]) || 0.001;

if (!fs.existsSync(inputFile)) {
  console.error(`Error: File ${inputFile} not found`);
  process.exit(1);
}

convertDEMToSlopePoints(inputFile, outputFile, resolution);
