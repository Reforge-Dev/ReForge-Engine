import { createContext, useContext } from 'react'
export const AssetPaths = createContext<string[]>([])
export const useAssetPaths = () => useContext(AssetPaths)
