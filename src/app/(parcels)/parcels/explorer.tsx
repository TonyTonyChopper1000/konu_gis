'use client';
import dynamic from 'next/dynamic';
export const Explorer = dynamic(() => import('@/parcels/App.jsx'), { ssr: false });
