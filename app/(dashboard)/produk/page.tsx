import { Actions, Badge, Chips, Icon, Item, PageHeader, Pagination, Search, Stats, Table, type Tone } from '../../../components/ui';

const PRODUCTS: [string, string, string, string, string, Tone][] = [
  ['Kopi Susu Gula Aren', 'KSS-001', 'Minuman', 'Rp 22.000', 'Tersedia (45)', 'green'],
  ['Burger Wagyu Spesial', 'FST-002', 'Makanan', 'Rp 45.000', 'Menipis (3)', 'amber'],
  ['Biji Kopi Arabika 250g', 'MER-005', 'Merchandise', 'Rp 85.000', 'Habis (0)', 'red'],
  ['Croissant Almond', 'SNK-010', 'Makanan', 'Rp 25.000', 'Tersedia (28)', 'green'],
];

export default function Page() {
  return (
    <>
      <PageHeader title="Produk & Kategori" desc="Kelola katalog, harga, dan stok.">
        <button className="btn-primary"><Icon name="add" />Tambah Produk</button>
      </PageHeader>
      <Stats items={[
        { label: 'Total Produk', value: '248', icon: 'inventory_2' },
        { label: 'Kategori Aktif', value: '12', icon: 'category' },
        { label: 'Stok Menipis', value: '5', icon: 'warning' },
      ]} />
      <section className="card">
        <div className="flex flex-wrap justify-between gap-2 p-3">
          <Chips items={['Semua Produk', 'Makanan', 'Minuman', 'Snack', 'Merchandise']} />
          <Search placeholder="Cari produk..." />
        </div>
        <Table head={['Produk', 'Kategori', 'Harga', 'Status Stok', 'Aksi']}
          rows={PRODUCTS.map(([name, sku, cat, price, status, tone]) => [
            <Item key="n" name={name} sub={`SKU: ${sku}`} />, cat, price,
            <Badge key="s" tone={tone}>{status}</Badge>, <Actions key="a" icons={['edit', 'delete']} />,
          ])} />
        <Pagination info="Menampilkan 1-4 dari 248 produk" pages={3} />
      </section>
    </>
  );
}
