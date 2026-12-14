import './globals.css';
export const metadata = {
  title: 'Real-World Farm Pixel — Nông trại pixel trên vườn thật',
  description: 'Khoanh mảnh vườn thật trên bản đồ vệ tinh, dựng nông trại pixel đúng hình dáng vườn, quy hoạch ruộng đường nhà chuồng xưởng như thị trấn nhỏ, trồng trọt chăn nuôi theo nhịp ngày game riêng, gặp mọi người chơi trên bản đồ tổng.',
};
export default function RootLayout({ children }) {
  return <html lang="vi"><body>{children}</body></html>;
}
