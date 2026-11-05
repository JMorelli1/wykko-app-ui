import AdminLayout from "./_components/AdminLayout";

export const metadata = { title: "Administrator | RingReady" };

const layout = ({ children }: { children: React.ReactNode }) => {
  return <AdminLayout>{children}</AdminLayout>;
};

export default layout;
