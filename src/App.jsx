import React, { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { StoreProvider } from './store/StoreContext.jsx';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Shop from './pages/Shop.jsx';
import Product from './pages/Product.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import OrderPage from './pages/OrderPage.jsx';
import Track from './pages/Track.jsx';
import Fit from './pages/Fit.jsx';
import Account from './pages/Account.jsx';
import Info from './pages/Info.jsx';
import NotFound from './pages/NotFound.jsx';
import CmsPage from './pages/CmsPage.jsx';
import Blog from './pages/Blog.jsx';
import BlogPost from './pages/BlogPost.jsx';
import { Navigate, useParams } from 'react-router-dom';

const HelpRedirect = () => <Navigate to={'/pages/' + useParams().page} replace />;

const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { if (!window.location.hash) window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  return (
    <StoreProvider>
      <ScrollTop />
      <Routes>
        <Route path="/admin/*" element={<Suspense fallback={<div className="page-loading">Loading back office…</div>}><AdminApp /></Suspense>} />
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="shop" element={<Shop />} />
          <Route path="shop/:category" element={<Shop />} />
          <Route path="product/:slug" element={<Product />} />
          <Route path="cart" element={<Cart />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="order/:number" element={<OrderPage />} />
          <Route path="track" element={<Track />} />
          <Route path="fit" element={<Fit />} />
          <Route path="account" element={<Account />} />
          <Route path="help/size-guide" element={<Info />} />
          <Route path="help/:page" element={<HelpRedirect />} />
          <Route path="pages/:slug" element={<CmsPage />} />
          <Route path="blog" element={<Blog />} />
          <Route path="blog/:slug" element={<BlogPost />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </StoreProvider>
  );
}
