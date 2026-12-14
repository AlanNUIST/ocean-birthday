# 潮生 · Ocean Birthday

[打开网页 · 你出生那天，海流向何方？](https://alannuist.github.io/ocean-birthday/)

从生日出发，沿着南极绕极流，重新认识连成一片的世界海洋。首页以艺术流线展示海洋轮廓。选好日期后，涟漪散开，地图切换到当天的日均再分析图层。可选取海上位置、切换五处导览点、缩放或暂停动画，并制作带署名的 PNG 海报。

右上角的「地名」控制地图和海报上的标注。全图标出七大洲、五大洋，放大后逐步显示岛屿与区域海域。陆地采用[站酷小薇体](https://github.com/google/fonts/tree/main/ofl/zcoolxiaowei)，海洋采用[马善政毛笔楷书](https://github.com/google/fonts/tree/main/ofl/mashanzheng)。字形以矢量轮廓随网页加载，遵循 [SIL OFL 1.1](assets/lettering-license.txt)。

## 这一天和平时有什么不同

打开历史日期后，可以切换「当日洋流」「冷暖差异」「海流差异」。三张图的流线始终取自所选日期。海报沿用当前图层、比例说明和图例。点击海面可固定位置，切换图层时保留选点。

- 参照来自同一产品的 [月气候态](https://data.marine.copernicus.eu/product/GLOBAL_MULTIYEAR_PHY_001_030/services) cmems_mod_glo_phy_my_0.083deg-climatology_P1M-m_202311，按[产品手册第 10 页](https://documentation.marine.copernicus.eu/PUM/CMEMS-GLO-PUM-001-030.pdf)使用 1993–2016 年相应月份的平均场。服务用 2004 年索引这 12 个气候月。闰日对比 2 月。1 月请求取索引月第二天，匹配最近的 1 月 1 日时间坐标，避开服务起点。
- 海温差为近表层位温之差，色标饱和范围为 ±3 °C。海流差异为速度矢量差的模 hypot(u−ū, v−v̄)，0.8 m/s 及以上共用色标端点。常年流速项为平均矢量的模。两者都可反映方向抵消效应。表格和统计用着色前的反演值。
- 在两套图层全部分量都有效的等经纬网格上按纬度余弦加权统计面积。海温偏差以 ±1 °C、海流矢量差以 0.10 和 0.30 m/s 分组，阈值仅供读图。面积占比取整时保留总和为 100%，局部温差按表格显示的一位小数相减。共同有效面积少于当日有效面积 85% 时隐藏比较。
- 自动导览限于 42 个固定海上位置中有效的点，依次选出偏暖和偏冷各一处（绝对差较大的优先）及海流矢量差最大的一处，重合时去重。小于 0.2 °C 或 0.04 m/s 的差异不作重点推荐。数值描述相对月平均的偏差，不能推断历史排名、重现期、统计显著性或海洋热浪。没有基准数据时仅展示可用的当天信息。
- 构建时尝试缓存 12 个按内容命名的月份文件，网页每次仅读取相关月份。缓存缺失时按需读取官方 WMTS。日期和月份缓存各保留最近载入的两份，互相独立。

## 数据与边界

- 海岸线使用 QGIS 随附的 Natural Earth 1:10m 简化面数据，栅格化为海陆掩膜。用 [PROJ Spilhaus](https://proj.org/en/stable/operations/projections/spilhaus.html) 默认 WGS84 参数反算球面坐标，用局部基向量旋转流向。陆地面积与形状存在投影变形。
- 历史图源为 [Copernicus Marine GLORYS12V1](https://doi.org/10.48670/moi-00021)，产品 GLOBAL_MULTIYEAR_PHY_001_030，逐日数据集 cmems_mod_glo_phy_my_0.083deg_P1D-m，版本 202311。近表层东西向、南北向速度及位温分别对应 uo、vo、thetao。本版按产品目录核实的日期区间为 1993-01-01 至 2026-11-03。扩展日期前请在[产品目录](https://data.marine.copernicus.eu/product/GLOBAL_MULTIYEAR_PHY_001_030/services)核实，并同步修改 app.js 与页面说明。
- 浏览器请求 [WMTS](https://help.marine.copernicus.eu/en/articles/6478168-how-to-use-the-copernicus-marine-web-map-tile-service-wmts) 的 EPSG:4326 两个半球，在每半球 512 × 512 像素下对 viridis 色标反查。速度分量色标为 ±1.5 m/s，位温色标为 −2 至 34 °C。色标边界外的值会截断。双线性采样忽略无效像元。读数为地图估计值，不适合科研定量分析和航行。动画对速度进行非线性缩放，展示单日流场。粒子轨迹并非真实漂流路径。
- 首页、超出范围的日期、加载中及请求失败时，程序以日期为种子生成示意流线。地图明确区分“艺术预览”“艺术演绎”与再分析数据。六张瓦片均通过检查才会启用数值查询。导出海报保留数据性质说明。
- 无登录、无埋点。历史查询向 Copernicus Marine 发送所选日期。昵称仅由本地 Canvas 使用。日期不写入地址栏或本地存储。
- Contains modified Copernicus Marine Service information. [Natural Earth](https://www.naturalearthdata.com/) · [viridis](https://github.com/BIDS/colormap) by Nathaniel J. Smith and Stéfan van der Walt.

## 运行与维护

浏览器打开 index.html 即可浏览艺术模式，历史模式依赖外部网络及浏览器的跨域支持。也可在项目目录执行以下命令，用本地静态服务预览。

```sh
python3 -m http.server 8000
node --test tests/atlas.test.cjs
python3 tools/standalone.py
```

GitHub Pages 选择 GitHub Actions 作为发布来源。推送至 main 或手动运行 Ocean Birthday Pages 即可测试并发布。部署过程会尝试缓存 1993-06-25 的公开图层，超时则由网页按需读取。网站运行时无后端依赖，不需要在网页中放入账号或密钥。

如需更换预缓存日期，可运行 `python3 tools/cache_day.py 2000-02-29`。缓存内容会随站点公开。生成独立文件可运行 `python3 tools/standalone.py`，默认输出 dist/Ocean-Birthday.html。

投影查找表已提交，不需要每次重算。若更新海岸数据，安装 numpy、pillow、matplotlib、geopandas 与使用 PROJ 9.6 以上的 pyproj，再执行 `python3 tools/build_grid.py path/to/world_map.gpkg`，输入文件需含 EPSG:4326 的 countries 面图层。

地名位置保存在 names.js，坐标为 Spilhaus 正方形从左上角开始的千分比。增补地名时，将新用字加入 tools/lettering.py 对应的字符集，安装 fonttools 后执行 `python3 tools/lettering.py ZCOOLXiaoWei-Regular.ttf MaShanZheng-Regular.ttf` 即可重建字形。
