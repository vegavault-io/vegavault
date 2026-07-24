/*\
title: $:/widgets/autofly.js
type: application/javascript
module-type: widget
\*/
(function(){
"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;

var AutoFlyWidget = function(parseTreeNode,options) {
    this.initialise(parseTreeNode,options);
};

AutoFlyWidget.prototype = new Widget();

AutoFlyWidget.prototype.render = function(parent,nextSibling) {
    this.parentDomNode = parent;
    this.computeAttributes();
    this.execute();

    var gislink = this.getAttribute("gislink");
    // Only trigger flyto if embedded in an iframe (window.top !== window)
    if(gislink && typeof window !== "undefined" && window.top && window.top !== window) {
        setTimeout(function() {
            window.top.location.hash = "flyto-record:" + encodeURIComponent(gislink);
        }, 50);
    }
};

AutoFlyWidget.prototype.execute = function() {};

exports.autofly = AutoFlyWidget;

})();