import { ApiError, request } from './http';
import optimizeImage from './optimizeImage';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

/* Texts */
export const listTexts = (token) => request('/admin/texts', { token, fallbackMessage: 'Metinler yüklenemedi.' });
export const saveTexts = (items, token) => request('/admin/texts', { method: 'PUT', body: { items }, token, fallbackMessage: 'Metinler kaydedilemedi.' });

/* Settings */
export const getSettings = (token) => request('/admin/settings', { token, fallbackMessage: 'Ayarlar yüklenemedi.' });
export const updateSettings = (body, token) => request('/admin/settings', { method: 'PUT', body, token, fallbackMessage: 'Ayarlar kaydedilemedi.' });

/* Blog posts */
export const listPosts = (token) => request('/admin/posts', { token, fallbackMessage: 'Yazılar yüklenemedi.' });
export const listPostCategories = (token) => request('/admin/posts/categories', { token, fallbackMessage: 'Kategoriler yüklenemedi.' });
export const getPost = (id, token) => request(`/admin/posts/${encodeURIComponent(id)}`, { token, fallbackMessage: 'Yazı yüklenemedi.' });
export const createPost = (body, token) => request('/admin/posts', { method: 'POST', body, token, fallbackMessage: 'Yazı kaydedilemedi.' });
export const updatePost = (id, body, token) => request(`/admin/posts/${encodeURIComponent(id)}`, { method: 'PUT', body, token, fallbackMessage: 'Yazı kaydedilemedi.' });
export const deletePost = (id, token) => request(`/admin/posts/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Yazı silinemedi.' });

/* Videos */
export const listVideos = (token) => request('/admin/videos', { token, fallbackMessage: 'Videolar yüklenemedi.' });
export const createVideo = (body, token) => request('/admin/videos', { method: 'POST', body, token, fallbackMessage: 'Video kaydedilemedi.' });
export const updateVideo = (id, body, token) => request(`/admin/videos/${encodeURIComponent(id)}`, { method: 'PUT', body, token, fallbackMessage: 'Video kaydedilemedi.' });
export const deleteVideo = (id, token) => request(`/admin/videos/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Video silinemedi.' });

/* Publishing */
export const getPublishStatus = (token) => request('/admin/publish', { token, fallbackMessage: 'Yayın durumu alınamadı.' });
export const startPublish = (token) => request('/admin/publish', { method: 'POST', token, fallbackMessage: 'Yayınlama başlatılamadı.' });

/* Image upload (multipart, so not through request()) */
export const uploadProductImage = (file, token) => uploadImage('product-image', file, token);
export const uploadPostImage = (file, token) => uploadImage('post-image', file, token);
export const uploadProjectImage = (file, token) => uploadImage('project-image', file, token);

async function uploadImage(kind, file, token) {
  const form = new FormData();
  form.append('image', await optimizeImage(file));

  let response;

  try {
    response = await fetch(`${API_BASE_URL}/admin/uploads/${kind}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  } catch {
    throw new ApiError('Sunucuya ulaşılamadı.', 0);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(data.message || 'Görsel yüklenemedi.', response.status);
  }

  return data;
}

/* Product tables (Ürün tabloları) */
export const listFamilies = (token) => request('/admin/product-families', { token, fallbackMessage: 'Ürün tabloları yüklenemedi.' });
export const getFamily = (id, token) => request(`/admin/product-families/${encodeURIComponent(id)}`, { token, fallbackMessage: 'Ürün ailesi yüklenemedi.' });
export const createFamily = (body, token) => request('/admin/product-families', { method: 'POST', body, token, fallbackMessage: 'Ürün ailesi kaydedilemedi.' });
export const updateFamily = (id, body, token) => request(`/admin/product-families/${encodeURIComponent(id)}`, { method: 'PUT', body, token, fallbackMessage: 'Ürün ailesi kaydedilemedi.' });
export const deleteFamily = (id, token) => request(`/admin/product-families/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Ürün ailesi silinemedi.' });
export const importFamilies = (token) => request('/admin/product-families/import-defaults', { method: 'POST', token, fallbackMessage: 'Broşür tabloları aktarılamadı.' });

/* Product groups (Ürün Grupları) */
export const listProductGroups = (token) => request('/admin/product-groups', { token, fallbackMessage: 'Ürün grupları yüklenemedi.' });
export const createProductGroup = (body, token) => request('/admin/product-groups', { method: 'POST', body, token, fallbackMessage: 'Ürün grubu kaydedilemedi.' });
export const updateProductGroup = (id, body, token) => request(`/admin/product-groups/${encodeURIComponent(id)}`, { method: 'PUT', body, token, fallbackMessage: 'Ürün grubu kaydedilemedi.' });
export const deleteProductGroup = (id, token) => request(`/admin/product-groups/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Ürün grubu silinemedi.' });
export const importProductGroups = (token) => request('/admin/product-groups/import-defaults', { method: 'POST', token, fallbackMessage: 'Broşür grupları aktarılamadı.' });

/* Sectors (Sektörler) */
export const listSectors = (token) => request('/admin/sectors', { token, fallbackMessage: 'Sektörler yüklenemedi.' });
export const getSector = (id, token) => request(`/admin/sectors/${encodeURIComponent(id)}`, { token, fallbackMessage: 'Sektör yüklenemedi.' });
export const createSector = (body, token) => request('/admin/sectors', { method: 'POST', body, token, fallbackMessage: 'Sektör kaydedilemedi.' });
export const updateSector = (id, body, token) => request(`/admin/sectors/${encodeURIComponent(id)}`, { method: 'PUT', body, token, fallbackMessage: 'Sektör kaydedilemedi.' });
export const deleteSector = (id, token) => request(`/admin/sectors/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Sektör silinemedi.' });
export const importSectors = (token) => request('/admin/sectors/import-defaults', { method: 'POST', token, fallbackMessage: 'Broşür sektörleri aktarılamadı.' });

/* Cities (Şehirler) */
export const listCities = (token) => request('/admin/cities', { token, fallbackMessage: 'Şehirler yüklenemedi.' });
export const getCity = (id, token) => request(`/admin/cities/${encodeURIComponent(id)}`, { token, fallbackMessage: 'Şehir yüklenemedi.' });
export const createCity = (body, token) => request('/admin/cities', { method: 'POST', body, token, fallbackMessage: 'Şehir kaydedilemedi.' });
export const updateCity = (id, body, token) => request(`/admin/cities/${encodeURIComponent(id)}`, { method: 'PUT', body, token, fallbackMessage: 'Şehir kaydedilemedi.' });
export const deleteCity = (id, token) => request(`/admin/cities/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Şehir silinemedi.' });
export const uploadCityImage = (file, token) => uploadImage('city-image', file, token);

/* Reference projects (Referans projeler) */
export const listProjects = (token) => request('/admin/projects', { token, fallbackMessage: 'Projeler yüklenemedi.' });
export const createProject = (body, token) => request('/admin/projects', { method: 'POST', body, token, fallbackMessage: 'Proje kaydedilemedi.' });
export const updateProject = (id, body, token) => request(`/admin/projects/${encodeURIComponent(id)}`, { method: 'PUT', body, token, fallbackMessage: 'Proje kaydedilemedi.' });
export const deleteProject = (id, token) => request(`/admin/projects/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Proje silinemedi.' });
export const importProjects = (token) => request('/admin/projects/import-defaults', { method: 'POST', token, fallbackMessage: 'Broşür projeleri aktarılamadı.' });

/* Field photos (Saha fotoğrafları) */
export const uploadGalleryImage = (file, token) => uploadImage('gallery-image', file, token);
export const listGallery = (token) => request('/admin/gallery', { token, fallbackMessage: 'Fotoğraflar yüklenemedi.' });
export const createGalleryPhoto = (body, token) => request('/admin/gallery', { method: 'POST', body, token, fallbackMessage: 'Fotoğraf kaydedilemedi.' });
export const updateGalleryPhoto = (id, body, token) => request(`/admin/gallery/${encodeURIComponent(id)}`, { method: 'PUT', body, token, fallbackMessage: 'Fotoğraf kaydedilemedi.' });
export const deleteGalleryPhoto = (id, token) => request(`/admin/gallery/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Fotoğraf silinemedi.' });

/* Certificates (Kalite ve Sertifikalar) */
export const listCertificates = (token) => request('/admin/certificates', { token, fallbackMessage: 'Sertifikalar yüklenemedi.' });
export const createCertificate = (body, token) => request('/admin/certificates', { method: 'POST', body, token, fallbackMessage: 'Sertifika kaydedilemedi.' });
export const updateCertificate = (id, body, token) => request(`/admin/certificates/${encodeURIComponent(id)}`, { method: 'PUT', body, token, fallbackMessage: 'Sertifika kaydedilemedi.' });
export const deleteCertificate = (id, token) => request(`/admin/certificates/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Sertifika silinemedi.' });
export const importCertificates = (token) => request('/admin/certificates/import-defaults', { method: 'POST', token, fallbackMessage: 'Sertifikalar aktarılamadı.' });
export const uploadCertificateImage = (file, token) => uploadImage('certificate-image', file, token);

/* Technical drawing of a product table or model: PNG, JPG, PDF or DOCX (not resized or converted) */
export async function uploadProductDrawing(file, token) {
  const form = new FormData();
  form.append('file', file);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}/admin/uploads/product-drawing`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  } catch {
    throw new ApiError('Sunucuya ulaşılamadı.', 0);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.message || 'Teknik çizim yüklenemedi.', response.status);
  return data;
}

export async function uploadCertificateFile(file, token) {
  const form = new FormData();
  form.append('file', file);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}/admin/uploads/certificate-file`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  } catch {
    throw new ApiError('Sunucuya ulaşılamadı.', 0);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.message || 'PDF yüklenemedi.', response.status);
  return data;
}
