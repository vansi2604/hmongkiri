import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductImageGallery } from "@/components/products/ProductImageGallery";
import { ProductPurchasePanel } from "@/components/products/ProductPurchasePanel";
import {
  ProductFreeshipVoucherChip,
  ProductGuaranteesStrip,
  ProductShippingBlock,
} from "@/components/products/ProductShippingWidgets";
import { formatVND } from "@/lib/utils";
import { productService } from "@/services/product.service";
import {
  canBuyProduct,
  canRentProduct,
  canTailorProduct,
  formatCurrency,
  getCategoryLabel,
  getProductImageUrl,
  getServicePricing,
  getStockBadge,
} from "@/utils/product.utils";

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>;
}

export const instant = false;

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params;

  let product = null;
  try {
    product = await productService.getProductBySlugOrId(slug);
  } catch (error) {
    console.error("Lỗi nạp chi tiết sản phẩm từ API:", error);
  }

  if (!product) {
    notFound();
  }

  const mainImageUrl = getProductImageUrl(product);
  const categoryLabel = getCategoryLabel(product.category);
  const stockInfo = getStockBadge(product.stock ?? 0);
  const allowBuy = canBuyProduct(product);
  const allowRent = canRentProduct(product);
  const allowTailor = canTailorProduct(product);

  const salePricing = getServicePricing(product, "BUY");
  const rentalPricing = getServicePricing(product, "RENT");
  const tailorPricing = getServicePricing(product, "TAILOR");
  const primaryPricing = allowTailor && !allowBuy ? tailorPricing : salePricing;

  return (
    <main className="min-h-screen py-4 sm:py-6 bg-stone-100/50 pb-20 md:pb-12">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="text-xs text-stone-500 mb-3 flex items-center space-x-2">
          <Link href="/" className="hover:text-amber-800 transition-colors">
            Trang chủ
          </Link>
          <span>/</span>
          <Link href="/products" className="hover:text-amber-800 transition-colors">
            {categoryLabel}
          </Link>
          <span>/</span>
          <span className="text-stone-900 font-medium truncate max-w-xs">{product.name}</span>
        </nav>

        {/* Main Product Card Box (Shopee / Lazada style) */}
        <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-8 shadow-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
            {/* Left: Product Gallery (5 cols) */}
            <div className="lg:col-span-5 space-y-3">
              <ProductImageGallery
                productName={product.name}
                primaryImageUrl={mainImageUrl}
                images={product.images || []}
                badgeText={allowTailor && !allowBuy ? "✂️ May theo yêu cầu" : stockInfo.label}
                badgeClassName={
                  allowTailor && !allowBuy
                    ? "bg-amber-100 text-amber-900 border-amber-300"
                    : stockInfo.badgeClass
                }
              />

              {/* Share & Wishlist Bar */}
              <div className="flex items-center justify-between text-xs text-stone-500 pt-2 px-1">
                <div className="flex items-center gap-3">
                  <span>Chia sẻ:</span>
                  <span className="cursor-pointer hover:text-stone-900">Facebook</span>
                  <span className="cursor-pointer hover:text-stone-900">Zalo</span>
                  <span className="cursor-pointer hover:text-stone-900">Sao chép link</span>
                </div>
                <button type="button" className="flex items-center gap-1 hover:text-rose-600 cursor-pointer">
                  <span>❤️</span>
                  <span>Đã thích (428)</span>
                </button>
              </div>
            </div>

            {/* Right: Product Purchasing Details (7 cols) */}
            <div className="lg:col-span-7 flex flex-col space-y-4">
              {/* Product Title */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="bg-rose-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-xs uppercase">
                    Yêu Thích+
                  </span>
                  <span className="text-xs text-stone-500">{categoryLabel} Sa Pa</span>
                </div>
                <h1 className="text-lg sm:text-2xl font-bold text-stone-900 leading-snug">
                  {product.name}
                </h1>
                <span className="text-[11px] text-stone-400 font-mono mt-0.5 block">
                  Mã sản phẩm: #{product.id} • /{product.slug}
                </span>
              </div>

              {/* Rating, Reviews and Sold Counter Strip */}
              <div className="flex items-center gap-4 text-xs sm:text-sm border-b border-stone-100 pb-3">
                <div className="flex items-center gap-1.5 text-rose-600 font-bold border-b border-rose-600 pb-0.5">
                  <span>{product.rating || 5.0}</span>
                  <div className="flex text-amber-500 text-xs">★★★★★</div>
                </div>
                <span className="text-stone-300">|</span>
                <div className="text-stone-700">
                  <span className="font-bold underline text-stone-900">{product.reviewCount || 120}</span> Đánh Giá
                </div>
                <span className="text-stone-300">|</span>
                <div className="text-stone-700">
                  <span className="font-bold text-stone-900">{product.soldCount || 84}</span> Đã Bán
                </div>
              </div>

              {/* Mức Giá Theo Hình Thức Kinh Doanh (Bán / Thuê / May đo) */}
              <div className="bg-stone-50 rounded-2xl p-4 sm:p-5 border border-stone-200/90 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Giá Bán / Giá May Đo */}
                <div className="space-y-1.5">
                  <span className="text-xs text-stone-500 uppercase tracking-wider font-bold block">
                    {allowTailor && !allowBuy ? "Giá may đo theo yêu cầu" : "Giá mua đứt sản phẩm"}
                  </span>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-2xl sm:text-3xl font-black text-rose-600">
                      {formatVND(primaryPricing.final_price)}
                    </span>
                    {primaryPricing.is_on_sale &&
                      primaryPricing.original_price > primaryPricing.final_price && (
                        <span className="text-xs text-stone-400 line-through">
                          {formatVND(primaryPricing.original_price)}
                        </span>
                      )}
                    {primaryPricing.is_on_sale && primaryPricing.discount_percent > 0 && (
                      <span className="bg-amber-400 text-amber-950 font-black text-[10px] px-1.5 py-0.5 rounded-md uppercase">
                        -{primaryPricing.discount_percent}%
                      </span>
                    )}
                  </div>
                  {primaryPricing.is_on_sale && primaryPricing.promotion_name && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                      🏷️ {primaryPricing.promotion_name}
                    </span>
                  )}
                  {allowTailor && !allowBuy && (
                    <span className="text-[11px] text-amber-800 font-medium block">
                      ✂️ Thanh toán trước 100%, xưởng tiến hành may theo số đo &amp; giao tận nơi
                    </span>
                  )}
                </div>

                {/* Giá Thuê Theo Ngày (chỉ hiện nếu sản phẩm cho thuê) */}
                {allowRent ? (
                  <div className="sm:border-l sm:border-stone-200 sm:pl-4 space-y-1.5">
                    <span className="text-xs text-stone-500 uppercase tracking-wider font-bold block">
                      Giá thuê trang phục
                    </span>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-2xl sm:text-3xl font-black text-emerald-700">
                        {formatCurrency(rentalPricing.final_price)}
                      </span>
                      <span className="text-xs font-normal text-stone-500">/ngày</span>
                      {rentalPricing.is_on_sale &&
                        rentalPricing.original_price > rentalPricing.final_price && (
                          <span className="text-xs text-stone-400 line-through">
                            {formatCurrency(rentalPricing.original_price)}
                          </span>
                        )}
                      {rentalPricing.is_on_sale && rentalPricing.discount_percent > 0 && (
                        <span className="bg-emerald-600 text-white font-black text-[10px] px-1.5 py-0.5 rounded-md uppercase">
                          -{rentalPricing.discount_percent}%
                        </span>
                      )}
                    </div>
                    {rentalPricing.is_on_sale && rentalPricing.promotion_name && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                        🏷️ {rentalPricing.promotion_name}
                      </span>
                    )}
                    <span className="text-[11px] text-emerald-800 font-medium block">
                      ⚡ Vẫn hỗ trợ mua đứt bình thường khi còn hàng
                    </span>
                  </div>
                ) : allowTailor && allowBuy ? (
                  <div className="sm:border-l sm:border-stone-200 sm:pl-4 space-y-1.5">
                    <span className="text-xs text-stone-500 uppercase tracking-wider font-bold block">
                      Giá may đo theo yêu cầu
                    </span>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-2xl sm:text-3xl font-black text-amber-800">
                        {formatVND(tailorPricing.final_price)}
                      </span>
                      {tailorPricing.is_on_sale &&
                        tailorPricing.original_price > tailorPricing.final_price && (
                          <span className="text-xs text-stone-400 line-through">
                            {formatVND(tailorPricing.original_price)}
                          </span>
                        )}
                      {tailorPricing.is_on_sale && tailorPricing.discount_percent > 0 && (
                        <span className="bg-amber-400 text-amber-950 font-black text-[10px] px-1.5 py-0.5 rounded-md uppercase">
                          -{tailorPricing.discount_percent}%
                        </span>
                      )}
                    </div>
                    {tailorPricing.is_on_sale && tailorPricing.promotion_name && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                        🏷️ {tailorPricing.promotion_name}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="sm:border-l sm:border-stone-200 sm:pl-4 space-y-1 flex flex-col justify-center">
                    <span className="text-xs text-stone-500 uppercase tracking-wider font-bold block">
                      Hình thức cung cấp
                    </span>
                    <span className="text-xs font-semibold text-stone-700">
                      {allowTailor
                        ? "✂️ Nhận may đo theo số đo riêng"
                        : "🛍️ Sản phẩm chỉ bán (không cho thuê)"}
                    </span>
                  </div>
                )}
              </div>

              {/* Vouchers Section */}
              <div className="flex items-start gap-4 text-xs py-2">
                <span className="text-stone-500 font-medium w-24 flex-shrink-0">Mã Giảm Giá:</span>
                <div className="flex flex-wrap gap-2">
                  <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded text-xs font-semibold">
                    Giảm 50k
                  </span>
                  <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded text-xs font-semibold">
                    Giảm 100k
                  </span>
                  <ProductFreeshipVoucherChip />
                </div>
              </div>

              {/* Shipping Block */}
              <ProductShippingBlock location={product.location} />

              {/* Mô tả chất liệu di sản */}
              {product.description && (
                <div className="flex items-start gap-4 text-xs py-2 border-t border-stone-100">
                  <span className="text-stone-500 font-medium w-24 flex-shrink-0">Chất Liệu:</span>
                  <p className="text-stone-700 text-xs leading-relaxed flex-1">
                    {product.description}
                  </p>
                </div>
              )}

              {/* Size, Quantity & CTA Buttons theo nhóm dịch vụ */}
              <ProductPurchasePanel
                productId={Number(product.id)}
                stock={product.stock ?? 0}
                allowBuy={allowBuy}
                allowRent={allowRent}
                allowTailor={allowTailor}
              />

              {/* Guarantees */}
              <ProductGuaranteesStrip />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
