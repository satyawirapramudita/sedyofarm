import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'sedyofarm',
    short_name: 'sedyofarm',
    description: 'Showcase riset dan katalog pemasaran kelompok ternak Banyurejo.',
    start_url: '/id',
    display: 'standalone',
    background_color: '#F6F5EF',
    theme_color: '#173B2B',
    lang: 'id',
    icons: [{ src: '/images/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' }],
  };
}
