"""
Convert DEM TIF to GeoJSON slope analysis points
Usage: python scripts/convert-dem.py <input.tif> <output.geojson> [resolution]
Example: python scripts/convert-dem.py dem_banjarnegara.tif public/data/dem-slope.geojson 0.001
"""

import sys
import os
import json

try:
    import numpy as np
    from osgeo import gdal, osr
except ImportError:
    print("Error: Required libraries not installed.")
    print("Install with:")
    print("  pip install numpy gdal")
    print("\nOr install GDAL from: https://gdal.org/download.html")
    sys.exit(1)


def calculate_slope(dem_array, cell_size_x, cell_size_y):
    """Calculate slope from DEM using Sobel operator"""
    # Calculate gradients
    dzdx = np.zeros_like(dem_array)
    dzdy = np.zeros_like(dem_array)
    
    # Sobel kernels
    dzdx[1:-1, 1:-1] = (
        dem_array[0:-2, 2:] - dem_array[0:-2, 0:-2] +
        2 * (dem_array[1:-1, 2:] - dem_array[1:-1, 0:-2]) +
        dem_array[2:, 2:] - dem_array[2:, 0:-2]
    ) / (8 * cell_size_x)
    
    dzdy[1:-1, 1:-1] = (
        dem_array[2:, 0:-2] - dem_array[0:-2, 0:-2] +
        2 * (dem_array[2:, 1:-1] - dem_array[0:-2, 1:-1]) +
        dem_array[2:, 2:] - dem_array[0:-2, 2:]
    ) / (8 * cell_size_y)
    
    # Calculate slope in degrees
    slope = np.arctan(np.sqrt(dzdx**2 + dzdy**2)) * (180 / np.pi)
    return slope


def convert_dem_to_slope_geojson(input_tif, output_geojson, resolution=0.001):
    """Convert DEM TIF to GeoJSON points with slope values"""
    
    print(f"Loading DEM: {input_tif}")
    
    # Open GeoTIFF
    ds = gdal.Open(input_tif)
    if ds is None:
        print(f"Error: Cannot open {input_tif}")
        sys.exit(1)
    
    # Get geotransform
    gt = ds.GetGeoTransform()
    if gt is None:
        print("Error: Cannot read geotransform. File might not be georeferenced.")
        sys.exit(1)
    
    # Read DEM band
    band = ds.GetRasterBand(1)
    dem = band.ReadAsArray()
    nodata = band.GetNoDataValue()
    
    print(f"DEM Size: {dem.shape[1]}x{dem.shape[0]}")
    print(f"Extent: ({gt[0]}, {gt[3]}) to ({gt[0] + gt[1]*dem.shape[1]}, {gt[3] + gt[5]*dem.shape[0]})")
    
    # Calculate slope
    print("Calculating slope...")
    cell_size_x = abs(gt[1])  # Pixel width in meters/degrees
    cell_size_y = abs(gt[5])  # Pixel height in meters/degrees
    
    slope = calculate_slope(dem, cell_size_x, cell_size_y)
    
    # Replace nodata with NaN
    if nodata is not None:
        slope[slope == nodata] = np.nan
    
    # Create GeoJSON points
    print("Creating GeoJSON points...")
    features = []
    step = max(1, int(resolution / cell_size_x))  # Sample points based on resolution
    
    for y in range(0, slope.shape[0], step):
        for x in range(0, slope.shape[1], step):
            slope_val = slope[y, x]
            
            if np.isnan(slope_val):
                continue
            
            # Calculate coordinates
            lon = gt[0] + gt[1] * x + gt[2] * y
            lat = gt[3] + gt[4] * x + gt[5] * y
            
            # Determine risk level
            if slope_val > 40:
                risk_level = "SANGAT_TINGGI"
                risk_color = "#7f1d1d"
            elif slope_val > 30:
                risk_level = "TINGGI"
                risk_color = "#dc2626"
            elif slope_val > 20:
                risk_level = "SEDANG"
                risk_color = "#f59e0b"
            else:
                risk_level = "RENDAH"
                risk_color = "#10b981"
            
            feature = {
                "type": "Feature",
                "properties": {
                    "slope": round(float(slope_val), 2),
                    "risk_level": risk_level,
                    "risk_color": risk_color,
                    "elevation": round(float(dem[y, x]), 2) if dem[y, x] != nodata else None
                },
                "geometry": {
                    "type": "Point",
                    "coordinates": [round(lon, 6), round(lat, 6)]
                }
            }
            features.append(feature)
    
    # Create GeoJSON
    geojson = {
        "type": "FeatureCollection",
        "name": "DEM_Slope_Analysis",
        "crs": {
            "type": "name",
            "properties": {
                "name": "urn:ogc:def:crs:OGC:1.3:CRS84"
            }
        },
        "properties": {
            "source": os.path.basename(input_tif),
            "resolution": resolution,
            "total_points": len(features),
            "description": "Slope analysis from DEM"
        },
        "features": features
    }
    
    # Save to file
    os.makedirs(os.path.dirname(output_geojson), exist_ok=True)
    with open(output_geojson, 'w', encoding='utf-8') as f:
        json.dump(geojson, f, indent=2, ensure_ascii=False)
    
    print(f"\n✓ Successfully created: {output_geojson}")
    print(f"  Total points: {len(features)}")
    print(f"  Sample resolution: {step} pixels")
    
    # Print statistics
    valid_slopes = slope[~np.isnan(slope)]
    print(f"\nSlope Statistics:")
    print(f"  Min: {np.min(valid_slopes):.2f}°")
    print(f"  Max: {np.max(valid_slopes):.2f}°")
    print(f"  Mean: {np.mean(valid_slopes):.2f}°")
    print(f"  > 40° (Very High): {np.sum(valid_slopes > 40)} points")
    print(f"  > 30° (High): {np.sum((valid_slopes > 30) & (valid_slopes <= 40))} points")
    print(f"  > 20° (Medium): {np.sum((valid_slopes > 20) & (valid_slopes <= 30))} points")
    print(f"  <= 20° (Low): {np.sum(valid_slopes <= 20)} points")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python scripts/convert-dem.py <input.tif> <output.geojson> [resolution]")
        print("Example: python scripts/convert-dem.py dem_banjarnegara.tif public/data/dem-slope.geojson 0.001")
        sys.exit(1)
    
    input_tif = sys.argv[1]
    output_geojson = sys.argv[2]
    resolution = float(sys.argv[3]) if len(sys.argv) > 3 else 0.001
    
    if not os.path.exists(input_tif):
        print(f"Error: File {input_tif} not found")
        sys.exit(1)
    
    convert_dem_to_slope_geojson(input_tif, output_geojson, resolution)
