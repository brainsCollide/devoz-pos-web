import { Actions, Badge, Chips, Icon, Item, PageHeader, Pagination, Stats, Table } from '../../../components/ui';

const ITEMS = [
  ['Telur Ayam Negeri', 'Peti (15 kg)', 'SKU-EGG-01', 'Produk Susu & Telur', '45 Peti', 'Rp 450.000'],
  ['Biji Kopi Arabika Robusta Blend', 'Kilogram (kg)', 'SKU-COF-09', 'Bahan Pokok', '4 kg', 'Rp 125.000'],
  ['Daging Sapi Slice Premium', 'Pack (500g)', 'SKU-MEAT-04', 'Bahan Pokok', '28 Pack', 'Rp 65.000'],
  ['Tepung Terigu Protein Tinggi', 'Sak (25 kg)', 'SKU-FLOUR-12', 'Bahan Pokok', '2 Sak', 'Rp 210.000'],
];
const LOW = ['SKU-COF-09', 'SKU-FLOUR-12'];

export default function Page() {
  return (
    <>
      <PageHeader title="Inventori Bahan" desc="Daftar bahan baku dan stok.">
        <button className="btn-outline"><Icon name="download" />Export Excel</button>
        <button className="btn-primary"><Icon name="add" />Tambah Bahan</button>
      </PageHeader>
      <Stats items={[
        { label: 'Total Bahan Baku', value: '148', icon: 'inventory_2', note: '+3 item minggu ini' },
        { label: 'Stok Menipis', value: '7', icon: 'warning', note: 'Perlu restock segera' },
        { label: 'Estimasi Nilai Aset', value: 'Rp 48,2 jt', icon: 'payments', note: 'Valuasi stabil' },
        { label: 'Supplier Aktif', value: '12', icon: 'local_shipping', note: '3 jadwal kirim hari ini' },
      ]} />
      <section className="card">
        <div className="p-3"><Chips items={['Semua Kategori', 'Bahan Pokok', 'Produk Susu & Telur', 'Bumbu & Rempah']} /></div>
        <Table head={['Nama Bahan', 'SKU', 'Kategori', 'Stok', 'Status', 'Harga Satuan', 'Aksi']}
          rows={ITEMS.map(([name, unit, sku, cat, stock, price]) => [
            <Item key="n" name={name} sub={unit} />, sku, cat, stock,
            LOW.includes(sku) ? <Badge key="s" tone="amber">Menipis</Badge> : <Badge key="s" tone="green">Aman</Badge>,
            price, <Actions key="a" icons={['edit', 'more_vert']} />,
          ])} />
        <Pagination info="Menampilkan 1-8 dari 148 item" pages={2} />
      </section>
    </>
  );
}
