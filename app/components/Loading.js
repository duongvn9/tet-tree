import Icon from './Icon';

// Shown at once while a page that reads the database is on its way (the loading.js files).
export default function Loading() {
  return <div className="loading-page" role="status" aria-label="Đang tải"><Icon e="🌸" /></div>;
}
