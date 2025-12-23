declare module "*.vue" {
    import type { DefineComponent } from "vue";
    // 这里的 component 定义让 TS 知道 .vue 文件导出一个 Vue 组件
    const component: DefineComponent<{}, {}, any>;
    export default component;
  }