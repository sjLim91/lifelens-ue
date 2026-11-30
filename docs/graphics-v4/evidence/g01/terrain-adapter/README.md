# Shared field surface mesh

The new renderer-source mesh module builds shared lattice vertices and a deterministic triangle topology directly from read-only Core elevation. The surface sampler interpolates on that same topology, rejects inconsistent shared-edge heights and leaves missing chunk interiors empty. The Canvas and WebGL comparison page both consume the module. The live observer still follows its existing renderer entry points while the planned G00 and G01 acceptance is open.

The Chromium run used the recorded lake, coast and coastal plains scenes at 412×915. Across six trials, 4,158 picking checks passed and no page exceptions were recorded. Triangle counts, water bounds and downstream coordinates matched the previous run. Internal vertex indices can differ because mesh construction now completes before river links are assembled. A local check also exercised adjacent edges, a missing diagonal chunk and seam mismatch rejection. [Raw Chromium evidence](metrics.json)

This change establishes geometry and sampling for the renderer comparison. Continuous biome material, relief art, streamed zoom/pan acceptance and product integration belong to the remaining implementation.
