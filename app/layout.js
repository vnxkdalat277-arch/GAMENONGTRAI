import './globals.css';
export const metadata = {
  title: 'Real-World Farm 3D — Nông trại trên vườn thật',
  description: 'Khoanh mảnh vườn thật trên bản đồ vệ tinh, dựng nông trại 3D đúng hình dáng vườn, trồng trọt chăn nuôi theo ngày đêm và thời tiết thật, gặp mọi người chơi trên bản đồ tổng.',
};
export default function RootLayout({ children }) {
  return <html lang="vi"><body>{children}</body></html>;
}
