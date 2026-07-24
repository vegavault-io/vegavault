(function(){
"use strict";

exports.name = "numberfmt";
exports.params = [
    {name: "value"}
];

exports.run = function(value) {
    if (value === undefined || value === null || value === "") return "";
    var num = parseFloat(String(value).replace(/,/g, ""));
    if (isNaN(num)) return value;
    return num.toLocaleString("en-US");
};

})();
