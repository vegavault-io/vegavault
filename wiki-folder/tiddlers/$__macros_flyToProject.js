(function(){
"use strict";

exports.name = "flyToProject";
exports.params = [];

exports.run = function() {
    if (typeof window !== 'undefined' && window.parent) {
        window.parent.postMessage({
            command: 'flyTo',
            type: 'project'
        }, '*');
    }
    return "";
};

})();