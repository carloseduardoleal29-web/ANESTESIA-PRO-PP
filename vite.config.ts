import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [
    tailwindcss(),
    react()
  ],
  server: {
    port: 3000,
    host: true
  },
  preview: {
    port: 3000,
    host: true
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules/firebase')) {
            return 'vendor-firebase';
          }
          if (id.includes('node_modules/jspdf') || id.includes('node_modules/html2canvas') || id.includes('node_modules/dompurify')) {
            return 'vendor-pdf';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('src/components/EducationModule') || id.includes('src/components/education/')) {
            return 'module-education';
          }
          if (id.includes('src/components/PreanesthesiaModule') || id.includes('src/components/preanesthesia/')) {
            return 'module-preanesthesia';
          }
          if (id.includes('src/components/EliteLabModule') || id.includes('src/components/MedicalArticleTranslator')) {
            return 'module-elitelab';
          }
          if (id.includes('src/data/clinicalCase') || id.includes('src/data/vademecumData') || id.includes('src/components/crisis/crisisProtocolsData')) {
            return 'data-clinical-bank';
          }
        }
      }
    }
  }
});

