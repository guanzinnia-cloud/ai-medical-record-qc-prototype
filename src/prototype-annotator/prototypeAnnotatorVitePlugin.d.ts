import type { Plugin } from "vite";
export type PrototypeAnnotatorVitePluginOptions = {
    endpoint?: string;
    assetsEndpoint?: string;
    specsEndpoint?: string;
    annotationsPath?: string;
    publicCopyPath?: string | false;
    publicDeployCopyPath?: string | false;
    assetsDir?: string;
    specsDir?: string;
    syncAssetsToPublic?: boolean;
    syncSpecsToPublic?: boolean;
    publicDir?: string;
    publicAssetsDir?: string;
    publicSpecsDir?: string;
};
export declare function prototypeAnnotatorWritePlugin(options?: PrototypeAnnotatorVitePluginOptions): Plugin;
export default prototypeAnnotatorWritePlugin;
