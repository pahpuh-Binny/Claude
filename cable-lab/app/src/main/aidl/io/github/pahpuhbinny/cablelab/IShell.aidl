package io.github.pahpuhbinny.cablelab;

interface IShell {
    void destroy() = 16777114;
    String dumpUsb() = 1;
    String readTypeC() = 2;
    int gadgetMbps() = 3;
}
