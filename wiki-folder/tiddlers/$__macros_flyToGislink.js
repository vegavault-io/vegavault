(function(){
"use strict";

exports.name = "flyToGislink";
exports.params = [
    {name: "gislink"}
];

exports.run = function(gislink) {
    if (typeof window !== 'undefined' && window.parent) {
        window.parent.postMessage({
            command: 'flyTo',
            gislink: gislink
        }, '*');
    }
    return "";
};

})();