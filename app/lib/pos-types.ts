export type PosCustomer = {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
};

export type PosCustomerMatch = PosCustomer & { account?: true };

export type PosProduct = {
  id: number;
  name: string;
  sku: string | null;
  image: string | null;
  priceCents: number;
  stock: number;
};

export type PosReceipt = { id: number; totalCents: number };

export const formatMx = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
}).format;
