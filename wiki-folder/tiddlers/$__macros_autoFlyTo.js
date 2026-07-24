/*\
title: $:/macros/autoFlyTo.js
type: application/javascript
module-type: macro

Auto fly to location when tiddler opens
\*/
(function(){
"use strict";

exports.name = "autoFlyTo";

exports.params = [
    {name: "gislink"}
];

exports.run = function(gislink) {
    // Only trigger flyto if embedded in an iframe (window.top !== window)
    if (typeof window !== 'undefined' && window.top && window.top !== window && gislink) {
        // Small delay to ensure the tiddler is fully rendered
        setTimeout(function() {
            window.top.location.hash = 'flyto-record:' + encodeURIComponent(gislink);
            // Clear hash after a moment
            setTimeout(function() {
                window.top.location.hash = '';
            }, 100);
        }, 100);
    }
    return ""; // Don't render anything visible
};

})();