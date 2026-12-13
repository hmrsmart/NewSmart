//$( document ).ready(function() {
no_days = 1;
starting_at='';
ending_on='';
$((function(e){var a={series:[14,8,20,18],chart:{height:350,type:"donut"},dataLabels:{enabled:!1},legend:{show:!1},stroke:{show:!0,width:0},plotOptions:{pie:{donut:{size:"85%",background:"transparent",labels:{show:!0,name:{show:!0,fontSize:"29px",color:"#6c6f9a",offsetY:-10},value:{show:!0,fontSize:"26px",color:void 0,offsetY:16},total:{show:!0,showAlways:!1,label:"الاجازات",fontSize:"22px",fontWeight:600,color:"#373d3f"}}}}},responsive:[{breakpoint:480,options:{legend:{show:!1}}}],labels:["الاعتيادية","المرضية","بدون راتب","الرصيد المتبقي"],colors:["#3366ff","#f7284a","#fe7f00","#01c353"]};new ApexCharts(document.querySelector("#leavesoverview"),a).render(),$('input[name="singledaterange"]').daterangepicker({singleDatePicker:!0}),$('input[name="daterange"]').daterangepicker({opens:"left"},(function(e,a,o){
starting_at = e.format("MM/D/YYYY");
ending_on=a.format("MM/D/YYYY");
no_days = Math.round((a-e)/(1000 * 3600 * 24));
//console.log(sd)
$('#days').text(no_days);
console.log("A new date selection was made: "+e.format("MMMM D, YYYY")+" to "+a.format("MMMM D, YYYY"))})),$("#leave-range").on("change",(function(){

$(".leave-content").hide(),$("#"+$(this).val()).show()})),$(".select2").select2({minimumResultsForSearch:1/0,width:"100%"}),$(".leave-calendar").pignoseCalendar()}));

$( "#leave-form" ).submit(function( event ) {
event.preventDefault();
  alldata = $( this ).serializeArray();
//console.log( alldata );
adata={};
adata1={};
for (element of alldata) {
        
        if (element['value'] !== undefined) {
        adata1[element['name']] = element['value'];
       // if (adata['leave-range'] == 'single') adata[element['name']] = e.format("MMMM D, YYYY");
           // console.log( data[0][element['name']] );
        }
        
    }
//{"leave-range":"single","singledaterange":"02/01/2023","daterange":"02/01/2023 - 02/01/2023","leave-type":"2","reason":""}
adata['leave-type'] = adata1['leave-type'];

adata['reason'] = adata1['reason'];
adata['days'] = no_days;
if(adata1['leave-range'] == "multiple"){
adata['starting_at'] = starting_at
adata['ending_on'] = ending_on;
}else{
adata['starting_at'] = adata1['singledaterange'];
adata['ending_on'] = adata1['singledaterange'];
}
//console.log(alldata); 

var dat = JSON.stringify(adata); 
//employee = 'EMP-02992182';
//console.log(dat); 
   $.ajax({
                                              //async: true,
                                              url: 'api/in-data',
                                              type: 'POST',        
                                              data: { "tbl" : 14, "dat" : dat, _csrf : csrfp},
                                              
                                              success: function(arr) {
 

 },
                                      		
                                              error: function(e){  
                                                   console.log(e); 
                                              }
})

  console.log( dat );
  
});
//});