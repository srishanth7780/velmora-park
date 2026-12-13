import { seatManifestMulter, venue3dAssetMulter, venueBannerMulter } from '../config/multer.js';

export const uploadSeatManifest = seatManifestMulter.single('manifest');
export const uploadVenueBanner = venueBannerMulter.single('banner');
export const uploadVenue3dAsset = venue3dAssetMulter.single('asset');
