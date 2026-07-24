(function(){
"use strict";
console.log('Geohash macro loaded');
exports.name = "flyToGeohash";
exports.params = [{name: "geohash"}];
exports.run = function(geohash) {
    console.log('Flying to geohash:', geohash);
    if(window.parent) {
        window.parent.postMessage({
            command: 'flyToGeohash',
            geohash: geohash
        }, '*');
    }
    return "";
};
})();