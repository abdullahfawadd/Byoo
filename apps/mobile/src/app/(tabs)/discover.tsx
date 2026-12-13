import React, { useDeferredValue, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowRight, ArrowUpRight, ChevronDown, ChevronRight, MapPin, Search, SlidersHorizontal, X } from 'lucide-react-native';
import { sectors, type Category, type Pool, type Product } from '@byoo/contracts';
import { Brand, Chip, Status, T, between, face, row } from '@/components/ui';
import { DiscoveryHero } from '@/components/discovery-hero';
import { PoolCard, sectorLabel } from '@/components/market';
import { ScalePress } from '@/components/motion';
import { ProductPhoto } from '@/components/product-photo';
import { PoolMap } from '@/components/pool-map';
import { useByoo } from '@/lib/state';
import { query } from '@/lib/api';
import { useResource } from '@/lib/resource';
import { money } from '@/lib/format';

const modes = ['Nearby', 'Map', 'Sectors', 'Catalog'] as const;
type Mode = typeof modes[number];
type Item = { kind: 'pool'; entry: Pool } | { kind: 'product'; entry: Product };

function openProduct(product: Product) {
  router.push({ pathname: '/product/[id]', params: { id: product.id } });
}

export default function Discover() {
  const { local, colors, user, setLocal, coords, setCoords } = useByoo();
  const insets = useSafeAreaInsets();
  const sector = local.sector || user?.sector || 'G-9';
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [mode, setMode] = useState<Mode>('Nearby');
  const [radius, setRadius] = useState(2.5);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selected, setSelected] = useState<Pool | null>(null);
  const term = useDeferredValue(search.trim());
  const nearby = useResource<Pool[]>(query('/pools/nearby', { sector, ...coords, q: term, category, radiusKm: radius }), 30000);
  const catalog = useResource<Product[]>(mode === 'Catalog' || mode === 'Nearby' ? query('/catalog/products', { q: term, category }) : null);
  const categories = useResource<Category[]>(filterOpen ? '/catalog/categories' : null);
  const center = coords || sectors.find(s => s.id === sector) || sectors[0];
  const unfiltered = !term && !category;
  const feature = mode === 'Nearby' && unfiltered ? nearby.data?.[0] : undefined;
  const catalogFeature = mode === 'Nearby' && unfiltered && nearby.data?.length === 0
    ? catalog.data?.find(p => p.sku.startsWith('RICE-')) ?? catalog.data?.[0] : undefined;
  const pools = feature ? nearby.data?.slice(1) : nearby.data;
  const active = mode === 'Catalog' ? catalog : nearby;
  const items: Item[] = mode === 'Catalog' ? (catalog.data ?? []).map(entry => ({ kind: 'product', entry }))
    : mode === 'Nearby' ? (pools ?? []).map(entry => ({ kind: 'pool', entry })) : [];

  function changeMode(target: Mode) {
    setMode(target);
    setSelected(null);
  }

  function changeSector(id: string) {
    setLocal({ sector: id });
    setCoords(null);
    changeMode('Nearby');
  }

  function refresh() {
    void nearby.refresh();
    void catalog.refresh();
    if (filterOpen) void categories.refresh();
  }

  const section = mode === 'Catalog' ? 'Product catalog' : mode === 'Map' ? 'Pool map'
    : feature ? 'More neighbourhood pools' : 'Nearby pools';

  const header = <View style={styles.header}>
    <View style={between}><Brand/>
      <Pressable accessibilityRole="button" accessibilityLabel={`Choose sector, ${sectorLabel(sector)}`} onPress={() => changeMode(mode === 'Sectors' ? 'Nearby' : 'Sectors')}
        style={({ pressed }) => [styles.sector, { backgroundColor: colors.elevated, opacity: pressed ? .72 : 1 }]}>
        <MapPin size={15} color={colors.primary}/><T kind="label">{sectorLabel(sector)}</T><ChevronDown size={15} color={colors.muted}/>
      </Pressable>
    </View>
    <View style={[between, { alignItems: 'flex-end' }]}><View style={{ flex: 1, gap: 1 }}>
      <T kind="small" color={colors.muted}>Islamabad · {sectorLabel(sector)}</T>
      <T kind="hero" accessibilityRole="header" style={{ fontSize: 33, lineHeight: 40 }}>{mode==='Catalog'?'Pantry':mode==='Map'?'Pool map':mode==='Sectors'?'Sectors':'Near you'}</T>
    </View><View style={[row, { gap: 4 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Search the market" accessibilityState={{ expanded: searchOpen }}
        onPress={() => { if (searchOpen) setSearch(''); setSearchOpen(!searchOpen); }}
        style={({ pressed }) => [styles.circle, { backgroundColor: searchOpen || pressed ? colors.lavender : colors.surface, borderColor: colors.border }]}>
        {searchOpen ? <X color={colors.text} size={19}/> : <Search color={colors.text} size={20}/>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Filter by category and radius" accessibilityState={{ expanded: filterOpen }} onPress={() => setFilterOpen(!filterOpen)}
        style={({ pressed }) => [styles.circle, { backgroundColor: filterOpen || pressed || category || radius !== 2.5 ? colors.lavender : colors.surface, borderColor: colors.border }]}>
        <SlidersHorizontal color={colors.text} size={19}/>
      </Pressable>
    </View></View>
    {searchOpen && <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.primary }]}><Search size={17} color={colors.muted}/>
      <TextInput autoFocus accessibilityLabel="Search products and pools" value={search} onChangeText={setSearch} placeholder="Rice, atta, tea…" returnKeyType="search" placeholderTextColor={colors.muted} selectionColor={colors.primary}
        style={{ flex: 1, minHeight: 48, color: colors.text, fontFamily: face.body, fontSize: 16 }}/></View>}
    {filterOpen && <View style={[styles.filters, { borderColor: colors.border }]}>
      <T kind="label">Category</T><ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap: 6}}>
        <Chip label="All essentials" active={!category} onPress={() => setCategory('')}/>
        {categories.data?.map(c => <Chip key={c.id} label={c.name} active={category === c.id} onPress={() => setCategory(c.id)}/>)}
      </ScrollView><Status loading={categories.loading && !categories.data} error={categories.error} refresh={categories.refresh}/>
      {mode !== 'Catalog' && <><T kind="label">Distance</T><View style={row}>{[2.5, 5, 10].map(k => <Chip key={k} label={k + ' km'} active={radius === k} onPress={() => { setRadius(k); setSelected(null); }}/>)}</View></>}
    </View>}
    <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: colors.elevated, borderColor: colors.border }]}>{modes.map(item => {
      const chosen = mode === item;
      return <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: chosen }} onPress={() => changeMode(item)}
        style={({ pressed }) => [styles.tab, { backgroundColor: chosen ? colors.surface : 'transparent', opacity: pressed ? .72 : 1 }]}>
        <T kind="label" color={chosen ? colors.primaryDeep : colors.muted}>{item}</T>
      </Pressable>;
    })}</View>
    {feature && <DiscoveryHero product={feature.product} pool={feature} open={() => router.push({ pathname: '/pool/[id]', params: { id: feature.id } })}/>}
    {catalogFeature && <DiscoveryHero product={catalogFeature} open={() => openProduct(catalogFeature)}/>}
    {mode === 'Sectors' ? <View style={styles.sectorList}><T kind="title">Choose a sector</T>{sectors.map(s =>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: s.id === sector }} key={s.id} onPress={() => changeSector(s.id)}
        style={({ pressed }) => [styles.sectorRow, { borderColor: colors.border, opacity: pressed ? .65 : 1 }]}>
        <MapPin size={18} color={s.id === sector ? colors.primary : colors.muted}/><T kind="subhead" style={{ flex: 1 }}>{s.label}</T>
        {s.id === sector && <T kind="small" color={colors.primaryDeep}>Selected</T>}<ChevronRight size={17} color={colors.muted}/>
      </Pressable>)}</View> : <>
      {(!feature || Boolean(pools?.length)) && <View style={between}><T kind="subhead" accessibilityRole="header">{section}</T>
        <T kind="small" color={colors.muted}>{mode === 'Catalog' ? catalog.data?.length : radius + ' km'}</T></View>}
      {mode === 'Map' && <><PoolMap center={center} pools={nearby.data || []} radius={radius} onSelect={setSelected}/>
        {selected && nearby.data?.some(p => p.id === selected.id) && <PoolCard pool={selected}/>}</>}
      <Status loading={active.loading && !active.data} error={active.error} refresh={active.refresh}
        empty={active.data?.length === 0 ? mode === 'Catalog' ? 'No products match these filters.' : `No open pools within ${radius} km of ${sector}. Try a wider radius or start a pool.` : undefined}/>
    </>}
  </View>;

  return <FlatList<Item> data={items} keyExtractor={item => item.entry.id}
    style={{ backgroundColor: colors.background }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
    contentContainerStyle={[styles.page, { paddingTop: insets.top + 8, paddingBottom: 24 + insets.bottom }]}
    onRefresh={refresh} refreshing={Boolean(active.loading && active.data)}
    ListHeaderComponent={header}
    renderItem={({ item }) => item.kind === 'pool' ? <PoolCard pool={item.entry}/> : <ProductRow product={item.entry}/>}
    ListFooterComponent={<View style={styles.footer}>
      {mode === 'Nearby' && unfiltered && Boolean(catalog.data?.length) && <View style={{ gap: 10 }}>
        <View style={between}><T kind="subhead">Market shelves</T><Pressable accessibilityRole="button" onPress={() => changeMode('Catalog')} style={styles.link}><T kind="label" color={colors.primaryDeep}>See all</T><ArrowRight size={15} color={colors.primaryDeep}/></Pressable></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {catalog.data!.slice(0, 8).map(p => <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.name + ', view product'} onPress={() => openProduct(p)} style={({ pressed }) => [styles.shelf, { opacity: pressed ? .78 : 1 }]}>
            <ProductPhoto product={p} style={styles.shelfPhoto}/><T numberOfLines={2} kind="label">{p.name}</T><T kind="small" color={colors.muted}>{money(p.wholesalePrice)}</T>
          </Pressable>)}
        </ScrollView>
      </View>}
      <ScalePress accessibilityRole="button" accessibilityLabel="Start a neighbourhood pool" onPress={() => router.push('/create')}
        style={[styles.start, { backgroundColor: colors.primary }]}>
        <View style={{ flex: 1, gap: 3 }}><T kind="subhead" color={colors.onPrimary}>Start a pool</T><T kind="small" color={colors.onPrimary} style={{ opacity: 0.85 }}>Choose an essential for your sector.</T></View><View style={[styles.startIcon, { backgroundColor: colors.citrus }]}><ArrowUpRight color={colors.accentInk} size={20}/></View>
      </ScalePress>
    </View>}/>;
}

function ProductRow({ product }: { product: Product }) {
  const { colors } = useByoo();
  return <ScalePress accessibilityRole="button" onPress={() => openProduct(product)} scaleTo={0.985} style={[styles.product, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <ProductPhoto product={product} style={styles.thumb}/><View style={{ flex: 1, gap: 3 }}>
      <T kind="subhead">{product.name}</T><T kind="small" color={colors.muted}>{product.unit}</T><T kind="label" color={colors.primaryDeep}>{money(product.wholesalePrice)}</T>
    </View><ChevronRight size={18} color={colors.muted}/>
  </ScalePress>;
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 740, alignSelf: 'center', paddingHorizontal: 20 },
  header: { gap: 14, marginBottom: 8 },
  sector: { ...row, minHeight: 44, gap: 6, paddingHorizontal: 14, borderRadius: 999 },
  circle: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1 },
  search: { ...row, minHeight: 50, paddingHorizontal: 16, borderWidth: 1, borderRadius: 999 },
  filters: { gap: 10, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 999, borderWidth: 1, gap: 4 },
  tab: { flex: 1, minHeight: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  sectorList: { gap: 5 },
  sectorRow: { ...row, minHeight: 57, borderBottomWidth: StyleSheet.hairlineWidth },
  product: { ...row, gap: 14, padding: 14, borderRadius: 22, borderWidth: 1, marginBottom: 10 },
  thumb: { width: 74, height: 78, borderRadius: 14 },
  footer: { gap: 20, marginTop: 14 },
  link: { ...row, minHeight: 44, gap: 4 },
  shelf: { width: 148, gap: 5 },
  shelfPhoto: { width: 148, height: 152, borderRadius: 20, marginBottom: 3 },
  start: { ...between, paddingHorizontal: 20, paddingVertical: 18, borderRadius: 26 },
  startIcon: { width: 44, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
