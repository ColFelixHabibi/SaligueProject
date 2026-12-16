
'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCart } from '@/hooks/use-cart-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Trash2, ShoppingCart } from 'lucide-react';
import { productHref } from '@/lib/links';
import { DiscountTag } from '@/components/discount-tag';

export default function CartPage() {
  const { cartItems, removeFromCart, updateQuantity } = useCart();

  const total = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return (
    <div className="container mx-auto max-w-4xl py-8 px-4 md:py-12">
      <div className="mb-6 text-center md:mb-12">
        <ShoppingCart className="mx-auto mb-4 hidden h-16 w-16 text-primary md:block" />
        <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight">Your Cart</h1>
      </div>

      {cartItems.length > 0 ? (
        <div className="grid md:grid-cols-3 gap-8">
          <div className="md:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Outfits ({cartItems.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y">
                  {cartItems.map((item) => (
                    <div key={item.id} className="flex items-start gap-4 p-4 sm:items-center">
                      <Image
                        src={item.image}
                        alt={item.name}
                        width={80}
                        height={100}
                        className="h-[100px] w-20 shrink-0 rounded-md bg-muted object-contain p-1"
                      />
                      {/* Phones: how many and Remove sit under the name; beside it they squeezed it and ran off the screen. */}
                      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <Link href={productHref(item)} className="font-semibold hover:underline">
                          {item.name}
                        </Link>
                        <p className="text-sm text-muted-foreground">{item.shop?.name ?? item.seller}</p>
                        <p className="text-lg font-bold text-primary mt-1">${Number(item.price).toFixed(2)}</p>
                        {/* The line shows what is paid; a post on sale also shows the usual price crossed out. */}
                        {item.discount && <DiscountTag percent={item.discount.percent} was={item.discount.was} className="mt-1" />}
                        {item.stock === 0 ? (
                          <p className="text-xs font-semibold text-destructive">Sold out — remove it to check out</p>
                        ) : item.stock != null && item.quantity > item.stock ? (
                          <p className="text-xs font-semibold text-destructive">Only {item.stock} left</p>
                        ) : item.stock != null && item.stock <= 3 ? (
                          <p className="text-xs font-semibold text-amber-600">Only {item.stock} left</p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          aria-label={`How many: ${item.name}`}
                          min="1"
                          max={item.stock ?? 99}
                          value={item.quantity}
                          onChange={(e) => updateQuantity(item.id, Math.min(item.stock ?? 99, parseInt(e.target.value, 10) || 1))}
                          className="w-16 h-9 text-center"
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => removeFromCart(item.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="sr-only">Remove</span>
                        </Button>
                      </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
          <div>
            <Card>
              <CardHeader>
                <CardTitle>Order Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between font-bold text-lg">
                  <span>Total</span>
                  <span>${total.toFixed(2)}</span>
                </div>
              </CardContent>
              <CardFooter>
                <Button size="lg" className="w-full" asChild>
                  <Link href="/checkout">Proceed to Checkout</Link>
                </Button>
              </CardFooter>
            </Card>
          </div>
        </div>
      ) : (
        <div className="text-center py-16 border-2 border-dashed rounded-lg">
          <h2 className="text-2xl font-semibold text-muted-foreground">Your cart is empty</h2>
          <Button asChild className="mt-4">
            <Link href="/">Start Shopping</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
