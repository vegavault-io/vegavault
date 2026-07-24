/*\
title: $:/core/modules/startup/autofly.js
type: application/javascript
module-type: startup

Auto-fly when tiddler with gislink opens
\*/
(function(){
"use strict";

exports.name = "autofly";
exports.platforms = ["browser"];
exports.after = ["story"];
exports.synchronous = true;

exports.startup = function() {
    $tw.hooks.addHook("th-navigating", function(event) {
        var tiddler = $tw.wiki.getTiddler(event.navigateTo);
        // Only trigger flyto if embedded in an iframe (window.top !== window)
        if(tiddler && tiddler.fields.gislink && window.top !== window) {
            setTimeout(function() {
                if(window.top) {
                    window.top.location.hash = 'flyto-record:' + encodeURIComponent(tiddler.fields.gislink);
                }
            }, 100);
        }
        return event;
    });
};

})();